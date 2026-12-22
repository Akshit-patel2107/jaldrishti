import * as turf from "@turf/turf";

export interface CascadeSiteNode {
  id: string;
  name: string;
  type: string;
  lat: number;
  lng: number;
  elevationM: number | null;
  areaM2: number;
  rechargeM3Yr: number | null;
  communityDependency: number | null;
}

export interface ComputedCascadeEdge {
  upstreamId: string;
  downstreamId: string;
  distanceKm: number;
  elevationDropM: number;
  confidence: number;
  estimatedOverflowCaptureM3Yr: number;
  floodBufferScore: number;
}

/**
 * Derives hydrological cascade links between tanks/ponds/baolis using DEM elevation drop
 * and spatial proximity (<= 6 km along descending terrain).
 */
export function deriveDemCascadeLinks(sites: CascadeSiteNode[], maxDistanceKm = 6): ComputedCascadeEdge[] {
  const withElev = sites.filter(
    (s): s is CascadeSiteNode & { elevationM: number } =>
      s.elevationM !== null && Number.isFinite(s.elevationM)
  );
  const edges: ComputedCascadeEdge[] = [];

  for (const up of withElev) {
    let bestDown: (CascadeSiteNode & { elevationM: number }) | null = null;
    let bestDist = Infinity;
    let bestDrop = 0;

    for (const down of withElev) {
      if (down.id === up.id) continue;
      const drop = up.elevationM - down.elevationM;
      if (drop < 1.5) continue; // require meaningful gravity gradient (>= 1.5m)

      const distKm = turf.distance(turf.point([up.lng, up.lat]), turf.point([down.lng, down.lat]), {
        units: "kilometers",
      });
      if (distKm > maxDistanceKm || distKm < 0.03) continue;

      if (distKm < bestDist) {
        bestDist = distKm;
        bestDown = down;
        bestDrop = drop;
      }
    }

    if (bestDown) {
      const slopeGradient = bestDrop / (bestDist * 1000);
      const confidence = Math.min(0.95, Math.max(0.45, 0.55 + Math.min(0.35, slopeGradient * 25)));
      const upRecharge = up.rechargeM3Yr ?? up.areaM2 * 0.4;
      const estimatedOverflowCaptureM3Yr = Math.round(upRecharge * 0.22);
      const floodBufferScore = Math.min(
        100,
        Math.round((up.areaM2 + bestDown.areaM2) / 500 + (bestDown.communityDependency ?? 3) * 10)
      );

      edges.push({
        upstreamId: up.id,
        downstreamId: bestDown.id,
        distanceKm: Math.round(bestDist * 100) / 100,
        elevationDropM: Math.round(bestDrop * 10) / 10,
        confidence: Math.round(confidence * 100) / 100,
        estimatedOverflowCaptureM3Yr,
        floodBufferScore,
      });
    }
  }

  return edges;
}
