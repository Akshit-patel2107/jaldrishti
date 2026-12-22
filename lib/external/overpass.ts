import * as turf from "@turf/turf";
import { z } from "zod";
import {
  classifyOsmWaterBodyType,
  dedupeWaterBodyCandidates,
  type WaterBodyCandidate,
} from "../geo/dedupe";
import { fetchExternalJson, type ExternalResult } from "./http";

const osmLatLonSchema = z.object({
  lat: z.number(),
  lon: z.number(),
});

const osmMemberSchema = z.object({
  type: z.string(),
  ref: z.number(),
  role: z.string().optional(),
  geometry: z.array(osmLatLonSchema).optional(),
});

const osmElementSchema = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: osmLatLonSchema.optional(),
  geometry: z.array(osmLatLonSchema).optional(),
  members: z.array(osmMemberSchema).optional(),
  tags: z.record(z.string(), z.string()).optional(),
});

const overpassResponseSchema = z.object({
  version: z.number().optional(),
  elements: z.array(osmElementSchema),
});

export interface OverpassScanResult {
  candidates: WaterBodyCandidate[];
  rawElementCount: number;
  droppedDuplicates: number;
  truncated: boolean;
  queryUrl: string;
}

function closeRing(coords: Array<[number, number]>): Array<[number, number]> | null {
  if (coords.length < 3) return null;
  const first = coords[0];
  const last = coords[coords.length - 1];
  if (!first || !last) return null;
  if (first[0] !== last[0] || first[1] !== last[1]) {
    return [...coords, first];
  }
  return coords.length >= 4 ? coords : null;
}

function extractGeometryAndArea(
  el: z.infer<typeof osmElementSchema>
): { geoJson: GeoJSON.Polygon | GeoJSON.Point; lat: number; lng: number; areaM2: number } | null {
  if (el.geometry && el.geometry.length >= 3) {
    const ring = closeRing(el.geometry.map((p) => [p.lon, p.lat]));
    if (ring) {
      const poly: GeoJSON.Polygon = { type: "Polygon", coordinates: [ring] };
      const center = turf.centroid(poly);
      const areaM2 = Math.round(turf.area(poly) * 100) / 100;
      return {
        geoJson: poly,
        lng: el.center?.lon ?? center.geometry.coordinates[0] ?? ring[0]![0],
        lat: el.center?.lat ?? center.geometry.coordinates[1] ?? ring[0]![1],
        areaM2,
      };
    }
  }

  if (el.members) {
    const outer = el.members.find(
      (m) => m.role === "outer" && m.geometry && m.geometry.length >= 3
    );
    if (outer?.geometry) {
      const ring = closeRing(outer.geometry.map((p) => [p.lon, p.lat]));
      if (ring) {
        const poly: GeoJSON.Polygon = { type: "Polygon", coordinates: [ring] };
        const center = turf.centroid(poly);
        const areaM2 = Math.round(turf.area(poly) * 100) / 100;
        return {
          geoJson: poly,
          lng: el.center?.lon ?? center.geometry.coordinates[0] ?? ring[0]![0],
          lat: el.center?.lat ?? center.geometry.coordinates[1] ?? ring[0]![1],
          areaM2,
        };
      }
    }
  }

  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat !== undefined && lon !== undefined) {
    return {
      geoJson: { type: "Point", coordinates: [lon, lat] },
      lat,
      lng: lon,
      areaM2: 0,
    };
  }

  return null;
}

export function buildOverpassQuery(bbox: {
  south: number;
  west: number;
  north: number;
  east: number;
}): string {
  const b = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  return `[out:json][timeout:45];
(
  nwr["natural"="water"](${b});
  nwr["water"~"pond|tank|reservoir|basin|lake"](${b});
  nwr["historic"~"stepwell|baori|baoli|well"](${b});
  nwr["man_made"="reservoir_covered"](${b});
  nwr["landuse"~"basin|reservoir"](${b});
);
out geom center;`;
}

export async function fetchWaterBodiesFromOverpass(
  bbox: { south: number; west: number; north: number; east: number },
  maxStructures = 2000
): Promise<ExternalResult<OverpassScanResult>> {
  const endpoints = [
    process.env.OVERPASS_PRIMARY_URL ?? "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    process.env.OVERPASS_FALLBACK_URL ?? "https://overpass.kumi.systems/api/interpreter",
  ];

  const ql = buildOverpassQuery(bbox);
  const formBody = `data=${encodeURIComponent(ql)}`;

  let lastFailure: ExternalResult<OverpassScanResult> = {
    ok: false,
    errorCode: "OVERPASS_UNAVAILABLE",
    message: "All Overpass mirrors failed",
    url: endpoints[0]!,
  };

  for (const endpoint of endpoints) {
    const res = await fetchExternalJson({
      provider: "OVERPASS",
      url: endpoint,
      method: "POST",
      body: formBody,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      ttlMs: 7 * 24 * 60 * 60 * 1000,
      timeoutMs: 95_000,
      minIntervalMs: 3000,
      schema: overpassResponseSchema,
    });

    if (!res.ok) {
      lastFailure = res;
      continue;
    }

    const mapped: WaterBodyCandidate[] = [];
    for (const el of res.data.elements) {
      const tags = el.tags ?? {};
      const geom = extractGeometryAndArea(el);
      if (!geom) continue;
      const type = classifyOsmWaterBodyType(tags);
      const osmId = `${el.type}/${el.id}`;
      const defaultName = `${type.charAt(0)}${type.slice(1).toLowerCase()} #${el.id}`;
      mapped.push({
        osmId,
        sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
        name: tags.name ?? tags["name:en"] ?? defaultName,
        localName: tags["name:hi"] ?? tags.alt_name ?? tags.loc_name ?? null,
        type,
        lat: geom.lat,
        lng: geom.lng,
        areaM2: geom.areaM2,
        geoJson: geom.geoJson,
        tags,
      });
    }

    const { deduped, droppedCount } = dedupeWaterBodyCandidates(mapped, 25);
    const truncated = deduped.length > maxStructures;
    const sliced = truncated ? deduped.slice(0, maxStructures) : deduped;

    return {
      ok: true,
      data: {
        candidates: sliced,
        rawElementCount: res.data.elements.length,
        droppedDuplicates: droppedCount,
        truncated,
        queryUrl: endpoint,
      },
      provenance: res.provenance,
    };
  }

  return lastFailure;
}
