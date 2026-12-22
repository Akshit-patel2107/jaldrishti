import * as turf from "@turf/turf";
import { z } from "zod";
import { fetchExternalJson, type ExternalResult } from "./http";

const nominatimItemSchema = z.object({
  osm_id: z.number().or(z.string()).optional(),
  osm_type: z.string().optional(),
  lat: z.string(),
  lon: z.string(),
  display_name: z.string(),
  boundingbox: z.tuple([z.string(), z.string(), z.string(), z.string()]).optional(),
  geojson: z
    .object({
      type: z.string(),
      coordinates: z.unknown(),
    })
    .optional(),
});

const nominatimResponseSchema = z.array(nominatimItemSchema);

export interface ResolvedDistrictData {
  name: string;
  state: string;
  slug: string;
  displayName: string;
  centroidLat: number;
  centroidLng: number;
  osmRelationId: bigint | null;
  bbox: { south: number; north: number; west: number; east: number };
  multiPolygonGeoJson: {
    type: "MultiPolygon";
    coordinates: number[][][][];
  } | null;
}

export function slugifyDistrict(district: string, state: string): string {
  return `${district}-${state}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function toMultiPolygon(
  geojson: { type: string; coordinates?: unknown } | undefined
): ResolvedDistrictData["multiPolygonGeoJson"] {
  if (!geojson || geojson.coordinates === undefined) return null;
  if (geojson.type === "MultiPolygon") {
    return geojson as ResolvedDistrictData["multiPolygonGeoJson"];
  }
  if (geojson.type === "Polygon") {
    return {
      type: "MultiPolygon",
      coordinates: [geojson.coordinates as number[][][]],
    };
  }
  return null;
}

export async function resolveDistrictFromNominatim(
  district: string,
  state: string
): Promise<ExternalResult<ResolvedDistrictData>> {
  const baseUrl = process.env.NOMINATIM_URL ?? "https://nominatim.openstreetmap.org/search";
  const query = `${district}, ${state}, India`;
  const url = `${baseUrl}?format=jsonv2&polygon_geojson=1&limit=1&q=${encodeURIComponent(query)}`;

  const res = await fetchExternalJson({
    provider: "NOMINATIM",
    url,
    ttlMs: 30 * 24 * 60 * 60 * 1000,
    timeoutMs: 25_000,
    minIntervalMs: 1100,
    schema: nominatimResponseSchema,
  });

  if (!res.ok) return res;

  const first = res.data[0];
  if (!first) {
    return {
      ok: false,
      errorCode: "DISTRICT_NOT_FOUND",
      message: `Nominatim returned no boundary match for "${query}"`,
      url,
    };
  }

  const centroidLat = Number(first.lat);
  const centroidLng = Number(first.lon);
  const multiPolygonGeoJson = toMultiPolygon(first.geojson);

  let bbox = {
    south: centroidLat - 0.15,
    north: centroidLat + 0.15,
    west: centroidLng - 0.15,
    east: centroidLng + 0.15,
  };

  if (first.boundingbox) {
    bbox = {
      south: Number(first.boundingbox[0]),
      north: Number(first.boundingbox[1]),
      west: Number(first.boundingbox[2]),
      east: Number(first.boundingbox[3]),
    };
  } else if (multiPolygonGeoJson) {
    const [west, south, east, north] = turf.bbox(multiPolygonGeoJson);
    bbox = { south, north, west, east };
  }

  const osmRelationId =
    first.osm_type === "relation" && first.osm_id !== undefined
      ? BigInt(String(first.osm_id))
      : null;

  return {
    ok: true,
    data: {
      name: district.trim(),
      state: state.trim(),
      slug: slugifyDistrict(district, state),
      displayName: first.display_name,
      centroidLat,
      centroidLng,
      osmRelationId,
      bbox,
      multiPolygonGeoJson,
    },
    provenance: res.provenance,
  };
}
