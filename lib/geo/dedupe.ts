import { WaterBodyType } from "@prisma/client";
import * as turf from "@turf/turf";

export interface WaterBodyCandidate {
  osmId: string;
  sourceUrl: string;
  name: string;
  localName: string | null;
  type: WaterBodyType;
  lat: number;
  lng: number;
  areaM2: number;
  geoJson: GeoJSON.Polygon | GeoJSON.Point;
  tags: Record<string, string>;
}

export function classifyOsmWaterBodyType(tags: Record<string, string>): WaterBodyType {
  const historic = (tags.historic ?? "").toLowerCase();
  const water = (tags.water ?? "").toLowerCase();
  const manMade = (tags.man_made ?? "").toLowerCase();
  const landuse = (tags.landuse ?? "").toLowerCase();
  const combinedName = `${tags.name ?? ""} ${tags["name:hi"] ?? ""} ${tags.alt_name ?? ""}`.toLowerCase();

  if (
    /stepwell|baori|baoli|vav/.test(historic) ||
    /baori|baoli|stepwell|jhalra|vav/.test(combinedName)
  ) {
    return WaterBodyType.BAOLI;
  }
  if (/kund/.test(combinedName) || /kund/.test(historic)) {
    return WaterBodyType.KUND;
  }
  if (/\beri\b/.test(combinedName)) {
    return WaterBodyType.ERI;
  }
  if (/\bahar\b/.test(combinedName)) {
    return WaterBodyType.AHAR;
  }
  if (water === "tank" || /tank|talab|talav|johad|sagar/.test(combinedName)) {
    return WaterBodyType.TANK;
  }
  if (water === "pond" || tags.natural === "water" && /pond|pokhar/.test(combinedName)) {
    return WaterBodyType.POND;
  }
  if (
    water === "reservoir" ||
    landuse === "reservoir" ||
    manMade === "reservoir_covered" ||
    water === "basin" ||
    landuse === "basin"
  ) {
    return WaterBodyType.RESERVOIR;
  }
  if (tags.natural === "water" || water === "lake") {
    return WaterBodyType.POND;
  }
  return WaterBodyType.OTHER;
}

export function dedupeWaterBodyCandidates(
  candidates: WaterBodyCandidate[],
  distanceThresholdM = 25
): { deduped: WaterBodyCandidate[]; droppedCount: number } {
  const byOsmId = new Map<string, WaterBodyCandidate>();
  for (const item of candidates) {
    const existing = byOsmId.get(item.osmId);
    if (!existing || (existing.geoJson.type === "Point" && item.geoJson.type === "Polygon")) {
      byOsmId.set(item.osmId, item);
    }
  }

  const uniqueOsm = Array.from(byOsmId.values());
  // Prefer polygons with larger area and non-OTHER type first
  uniqueOsm.sort((a, b) => {
    const aPoly = a.geoJson.type === "Polygon" ? 1 : 0;
    const bPoly = b.geoJson.type === "Polygon" ? 1 : 0;
    if (aPoly !== bPoly) return bPoly - aPoly;
    if (b.areaM2 !== a.areaM2) return b.areaM2 - a.areaM2;
    return Object.keys(b.tags).length - Object.keys(a.tags).length;
  });

  const kept: WaterBodyCandidate[] = [];
  let droppedCount = candidates.length - uniqueOsm.length;

  for (const cand of uniqueOsm) {
    const candPt = turf.point([cand.lng, cand.lat]);
    const isDup = kept.some((existing) => {
      const sameOrCompatibleType =
        existing.type === cand.type ||
        existing.type === WaterBodyType.OTHER ||
        cand.type === WaterBodyType.OTHER;
      if (!sameOrCompatibleType) return false;
      const dMeters = turf.distance(candPt, turf.point([existing.lng, existing.lat]), {
        units: "meters",
      });
      return dMeters < distanceThresholdM;
    });
    if (isDup) {
      droppedCount += 1;
    } else {
      kept.push(cand);
    }
  }

  return { deduped: kept, droppedCount };
}
