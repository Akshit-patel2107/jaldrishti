import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fetchSentinelObservationsForSite } from "@/lib/external/sentinelStac";
import { HYDRO_FORMULA_VERSION } from "@/lib/hydro/recharge";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { monitorRunSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.MONITOR_AND_MRV);
  if (auth.error) return auth.error;

  let body: unknown = {};
  try {
    const text = await req.text();
    if (text) body = JSON.parse(text);
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = monitorRunSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid monitoring run request", parsed.error.flatten());
  }

  const site = await prisma.waterBody.findUnique({ where: { id: context.params.id } });
  if (!site) return apiError(404, "NOT_FOUND", "Water body not found");

  // Ensure real Sentinel scenes exist for the requested window or fetch live
  const dateTo = parsed.data.dateTo ? new Date(parsed.data.dateTo) : new Date();
  const dateFrom = parsed.data.dateFrom
    ? new Date(parsed.data.dateFrom)
    : new Date(dateTo.getTime() - 365 * 24 * 60 * 60 * 1000);

  let observations = await prisma.waterIndexObservation.findMany({
    where: { waterBodyId: site.id },
    orderBy: { acquiredAt: "asc" },
  });

  if (observations.length < 2) {
    const geomRows = await prisma.$queryRaw<Array<{ geojson: string | null }>>`
      SELECT ST_AsGeoJSON(geometry) AS geojson FROM "WaterBody" WHERE id = ${site.id}
    `;
    let geoJson: GeoJSON.Polygon | GeoJSON.Point = {
      type: "Point",
      coordinates: [site.lng, site.lat],
    };
    if (geomRows[0]?.geojson) {
      const g = JSON.parse(geomRows[0].geojson) as GeoJSON.Geometry;
      if (g.type === "Polygon" || g.type === "Point") geoJson = g;
    }

    const fetched = await fetchSentinelObservationsForSite({
      lat: site.lat,
      lng: site.lng,
      areaM2: site.areaM2,
      geometry: geoJson,
      dateFrom,
      dateTo,
      limit: 6,
    });

    if (!fetched.ok) {
      return apiError(502, fetched.errorCode, fetched.message, { url: fetched.url });
    }

    for (const obs of fetched.data) {
      await prisma.waterIndexObservation.upsert({
        where: { waterBodyId_sceneId: { waterBodyId: site.id, sceneId: obs.sceneId } },
        update: {
          ndwiMean: obs.ndwiMean,
          ndviMean: obs.ndviMean,
          mndwiMean: obs.mndwiMean,
          waterSpreadM2: obs.waterSpreadM2,
          sampleCount: obs.sampleCount,
        },
        create: {
          waterBodyId: site.id,
          provider: "SENTINEL_2_L2A",
          sceneId: obs.sceneId,
          acquiredAt: obs.acquiredAt,
          cloudCoverPct: obs.cloudCoverPct,
          ndwiMean: obs.ndwiMean,
          ndviMean: obs.ndviMean,
          mndwiMean: obs.mndwiMean,
          waterSpreadM2: obs.waterSpreadM2,
          sampleCount: obs.sampleCount,
          processingVersion: obs.processingVersion,
          assetsJson: obs.assetsJson as Prisma.InputJsonValue,
          provenanceJson: fetched.provenance as unknown as Prisma.InputJsonValue,
        },
      });
    }

    observations = await prisma.waterIndexObservation.findMany({
      where: { waterBodyId: site.id },
      orderBy: { acquiredAt: "asc" },
    });
  }

  if (observations.length < 2) {
    return apiError(
      422,
      "INSUFFICIENT_SCENES",
      "At least 2 distinct Sentinel-2 L2A cloud-free observations are required to compute a before/after MRV delta"
    );
  }

  const baseline =
    (parsed.data.baselineSceneId
      ? observations.find((o) => o.sceneId === parsed.data.baselineSceneId)
      : observations[0]) ?? observations[0]!;
  const current =
    (parsed.data.currentSceneId
      ? observations.find((o) => o.sceneId === parsed.data.currentSceneId)
      : observations[observations.length - 1]) ?? observations[observations.length - 1]!;

  const deltaNdwi = Math.round((current.ndwiMean - baseline.ndwiMean) * 10000) / 10000;
  const deltaNdvi = Math.round((current.ndviMean - baseline.ndviMean) * 10000) / 10000;
  const deltaWaterSpreadM2 =
    Math.round((current.waterSpreadM2 - baseline.waterSpreadM2) * 100) / 100;

  const storageAssump = await prisma.planningAssumption.findUnique({
    where: { key: "STORAGE_DEPTH_M" },
  });
  const storageDepthM = storageAssump?.valueNumeric ?? 2.5;
  const estimatedRechargeDeltaM3Yr =
    Math.round(deltaWaterSpreadM2 * storageDepthM * 0.6 * 100) / 100;

  const alerts: Array<{ level: "INFO" | "WARNING"; code: string; message: string }> = [];
  if (deltaNdwi < -0.08) {
    alerts.push({
      level: "WARNING",
      code: "NDWI_DROP",
      message: `NDWI declined by ${deltaNdwi.toFixed(4)} between ${baseline.sceneId} and ${current.sceneId}`,
    });
  }
  if (deltaWaterSpreadM2 > 0) {
    alerts.push({
      level: "INFO",
      code: "WATER_SPREAD_GAIN",
      message: `Surface water spread expanded by +${deltaWaterSpreadM2.toFixed(1)} m2`,
    });
  }

  const run = await prisma.monitoringRun.create({
    data: {
      waterBodyId: site.id,
      dateFrom: baseline.acquiredAt,
      dateTo: current.acquiredAt,
      baselineSceneId: baseline.sceneId,
      currentSceneId: current.sceneId,
      deltaNdwi,
      deltaNdvi,
      deltaWaterSpreadM2,
      estimatedRechargeDeltaM3Yr,
      alertsJson: alerts as unknown as Prisma.InputJsonValue,
      status: "COMPLETED",
      provenanceJson: {
        formulaVersion: HYDRO_FORMULA_VERSION,
        storageDepthAssumedM: storageDepthM,
        baselineAcquiredAt: baseline.acquiredAt.toISOString(),
        currentAcquiredAt: current.acquiredAt.toISOString(),
      } as Prisma.InputJsonValue,
    },
  });

  await recordAuditLog({
    userId: auth.user.id,
    action: "MRV_MONITORING_RUN",
    entityType: "MonitoringRun",
    entityId: run.id,
    meta: { waterBodyId: site.id, baseline: baseline.sceneId, current: current.sceneId, deltaNdwi },
    ip: extractClientIp(req),
  });

  return NextResponse.json({ run, baseline, current }, { status: 201 });
}
