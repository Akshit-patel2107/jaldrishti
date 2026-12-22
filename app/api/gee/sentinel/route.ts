import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { fetchSentinelObservationsForSite } from "@/lib/external/sentinelStac";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  waterBodyId: z.string().optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  refresh: z.enum(["0", "1"]).optional(),
});

export async function GET(req: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams.entries()));
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid Sentinel query", parsed.error.flatten());
  }

  const hasGeeKey = Boolean(process.env.GEE_SERVICE_ACCOUNT_KEY?.trim());
  const providerMode = hasGeeKey ? "GEE_PROXY" : "ELEMENT84_SENTINEL2_STAC";
  const { waterBodyId, lat, lng, refresh } = parsed.data;

  if (waterBodyId && isDatabaseConfigured()) {
    const obs = await prisma.waterIndexObservation.findMany({
      where: { waterBodyId },
      orderBy: { acquiredAt: "asc" },
      take: 24,
    });
    if (obs.length > 0 && refresh !== "1") {
      const baseline = obs[0]!;
      const latest = obs[obs.length - 1]!;
      return NextResponse.json({
        dataset: "COPERNICUS/S2_SR_HARMONIZED",
        providerMode,
        dataClass: "OBSERVED_SATELLITE",
        scenes: obs.map((o) => ({
          sceneId: o.sceneId,
          acquiredAt: o.acquiredAt.toISOString(),
          cloudCoverPct: o.cloudCoverPct,
          ndwiMean: o.ndwiMean,
          ndviMean: o.ndviMean,
          mndwiMean: o.mndwiMean,
          waterSpreadM2: o.waterSpreadM2,
        })),
        comparison: {
          before: {
            sceneId: baseline.sceneId,
            acquiredAt: baseline.acquiredAt.toISOString(),
            cloudCoverPct: baseline.cloudCoverPct,
            mndwi: baseline.mndwiMean ?? baseline.ndwiMean,
            ndwi: baseline.ndwiMean,
            ndvi: baseline.ndviMean,
            waterSpreadM2: baseline.waterSpreadM2,
          },
          after: {
            sceneId: latest.sceneId,
            acquiredAt: latest.acquiredAt.toISOString(),
            cloudCoverPct: latest.cloudCoverPct,
            mndwi: latest.mndwiMean ?? latest.ndwiMean,
            ndwi: latest.ndwiMean,
            ndvi: latest.ndviMean,
            waterSpreadM2: latest.waterSpreadM2,
          },
          deltaMndwi:
            Number(
              (
                (latest.mndwiMean ?? latest.ndwiMean) -
                (baseline.mndwiMean ?? baseline.ndwiMean)
              ).toFixed(4)
            ),
          deltaSpreadM2: Number((latest.waterSpreadM2 - baseline.waterSpreadM2).toFixed(1)),
        },
      });
    }
  }

  if (lat !== undefined && lng !== undefined) {
    const res = await fetchSentinelObservationsForSite({
      lat,
      lng,
      areaM2: 12000,
      geometry: { type: "Point", coordinates: [lng, lat] },
      limit: 4,
    });
    if (res.ok && res.data.length > 0) {
      const sorted = [...res.data].sort(
        (a, b) => a.acquiredAt.getTime() - b.acquiredAt.getTime()
      );
      const before = sorted[0]!;
      const after = sorted[sorted.length - 1]!;
      return NextResponse.json({
        dataset: "COPERNICUS/S2_SR_HARMONIZED",
        providerMode,
        dataClass: "OBSERVED_SATELLITE",
        scenes: sorted.map((s) => ({
          ...s,
          acquiredAt: s.acquiredAt.toISOString(),
        })),
        comparison: {
          before: {
            sceneId: before.sceneId,
            acquiredAt: before.acquiredAt.toISOString(),
            cloudCoverPct: before.cloudCoverPct,
            mndwi: before.mndwiMean ?? before.ndwiMean,
            ndwi: before.ndwiMean,
            ndvi: before.ndviMean,
            waterSpreadM2: before.waterSpreadM2,
          },
          after: {
            sceneId: after.sceneId,
            acquiredAt: after.acquiredAt.toISOString(),
            cloudCoverPct: after.cloudCoverPct,
            mndwi: after.mndwiMean ?? after.ndwiMean,
            ndwi: after.ndwiMean,
            ndvi: after.ndviMean,
            waterSpreadM2: after.waterSpreadM2,
          },
          deltaMndwi: Number(
            ((after.mndwiMean ?? after.ndwiMean) - (before.mndwiMean ?? before.ndwiMean)).toFixed(4)
          ),
          deltaSpreadM2: Number((after.waterSpreadM2 - before.waterSpreadM2).toFixed(1)),
        },
      });
    }
  }

  return NextResponse.json({
    dataset: "COPERNICUS/S2_SR_HARMONIZED",
    providerMode,
    dataClass: "MISSING",
    scenes: [],
    comparison: null,
  });
}
