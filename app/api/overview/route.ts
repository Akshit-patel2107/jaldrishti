import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OVERVIEW_CACHE_TTL_MS = 20_000;
let cachedOverview: { expiresAt: number; payload: unknown } | null = null;

function emptyOverview(dbConnected: boolean) {
  return {
    data: [],
    meta: { total: 0, dbConnected },
    aggregates: {
      totalStructures: 0,
      enrichedCount: 0,
      validatedCount: 0,
      scoredCount: 0,
      monitoringCount: 0,
      highPriorityCount: 0,
      totalRechargeM3Yr: 0,
      totalCostInr: 0,
      avgCostPerM3Inr: null,
      avgCompositeScore: null,
      lastExternalSyncAt: null,
      lastExternalProvider: null,
    },
    topRecommendation: null,
    hotspots: [],
    latestObservations: [],
    latestValidations: [],
    latestCertificates: [],
  };
}

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(emptyOverview(false));
  }

  if (cachedOverview && cachedOverview.expiresAt > Date.now()) {
    return NextResponse.json(cachedOverview.payload);
  }

  try {
    const [
      countsRows,
      districts,
      districtBoundaries,
      latestScores,
    ] = await Promise.all([
      prisma.$queryRaw<
        Array<{ totalStructures: number; enrichedCount: number; validatedCount: number; monitoringCount: number }>
      >`
        SELECT
          COUNT(*)::int AS "totalStructures",
          COUNT(*) FILTER (WHERE "status"::text <> 'DETECTED')::int AS "enrichedCount",
          COUNT(*) FILTER (WHERE "status"::text IN ('VALIDATED','VERIFIED','PLANNED','RESTORING','RESTORED','MONITORING'))::int AS "validatedCount",
          COUNT(*) FILTER (WHERE "status"::text = 'MONITORING')::int AS "monitoringCount"
        FROM "WaterBody"
      `,
      prisma.district.findMany({
        select: {
          id: true,
          name: true,
          state: true,
          slug: true,
          centroidLat: true,
          centroidLng: true,
          _count: { select: { waterBodies: true } },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.$queryRaw<Array<{ id: string; geojson: string | null }>>`
        SELECT id, ST_AsGeoJSON(boundary) AS geojson FROM "District" WHERE boundary IS NOT NULL
      `,
      prisma.$queryRaw<
        Array<{
          waterBodyId: string;
          name: string;
          type: string;
          districtId: string;
          districtName: string;
          state: string;
          lat: number;
          lng: number;
          areaM2: number;
          catchmentAreaM2: number | null;
          elevationM: number | null;
          rainfallMmYr: number | null;
          soilHsg: string | null;
          slopePct: number | null;
          lastNdwi: number | null;
          rechargeM3Yr: number;
          costInr: number;
          costPerM3Inr: number;
          compositeScore: number;
        }>
      >`
        SELECT DISTINCT ON (s."waterBodyId")
          s."waterBodyId",
          w."name",
          w."type"::text AS "type",
          w."districtId",
          d."name" AS "districtName",
          w."state",
          w."lat",
          w."lng",
          w."areaM2",
          w."catchmentAreaM2",
          w."elevationM",
          w."rainfallMmYr",
          w."soilHsg",
          w."slopePct",
          w."lastNdwi",
          s."rechargeM3Yr",
          s."costInr",
          s."costPerM3Inr",
          s."compositeScore"
        FROM "ScoreSnapshot" s
        JOIN "WaterBody" w ON w.id = s."waterBodyId"
        JOIN "District" d ON d.id = w."districtId"
        ORDER BY s."waterBodyId", s."computedAt" DESC
      `,
    ]);

    const totalStructures = countsRows[0]?.totalStructures ?? 0;
    const enrichedCount = countsRows[0]?.enrichedCount ?? 0;
    const validatedCount = countsRows[0]?.validatedCount ?? 0;
    const monitoringCount = countsRows[0]?.monitoringCount ?? 0;

    const [
      latestObservations,
      latestValidations,
      latestCertificates,
      latestSyncRow,
    ] = await Promise.all([
      prisma.waterIndexObservation.findMany({
        take: 16,
        orderBy: { acquiredAt: "desc" },
        include: {
          waterBody: { select: { id: true, name: true, type: true } },
        },
      }),
      prisma.communityValidation.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
        include: {
          waterBody: { select: { id: true, name: true, type: true } },
        },
      }),
      prisma.mrvCertificate.findMany({
        take: 4,
        orderBy: { issuedAt: "desc" },
        include: {
          waterBody: { select: { name: true } },
        },
      }),
      prisma.externalFetchCache.findFirst({
        orderBy: { fetchedAt: "desc" },
        select: { fetchedAt: true, provider: true },
      }),
    ]);

    const boundaryMap = new Map<string, unknown>();
    for (const row of districtBoundaries) {
      if (row.geojson) {
        try {
          boundaryMap.set(row.id, JSON.parse(row.geojson));
        } catch {
          // ignore malformed geojson
        }
      }
    }

    const sortedScores = [...latestScores].sort((a, b) => b.compositeScore - a.compositeScore);
    const totalRechargeM3Yr = sortedScores.reduce((acc, s) => acc + s.rechargeM3Yr, 0);
    const totalCostInr = sortedScores.reduce((acc, s) => acc + s.costInr, 0);
    const highPriorityCount = sortedScores.filter((s) => s.compositeScore >= 70).length;
    const avgCostPerM3Inr =
      totalRechargeM3Yr > 0 ? Math.round((totalCostInr / totalRechargeM3Yr) * 100) / 100 : null;
    const avgCompositeScore =
      sortedScores.length > 0
        ? Math.round(
            (sortedScores.reduce((acc, s) => acc + s.compositeScore, 0) / sortedScores.length) * 10
          ) / 10
        : null;

    const districtRollup = new Map<
      string,
      { rechargeM3Yr: number; costInr: number; scoreSum: number; scoredCount: number }
    >();
    for (const s of sortedScores) {
      const cur = districtRollup.get(s.districtId) ?? {
        rechargeM3Yr: 0,
        costInr: 0,
        scoreSum: 0,
        scoredCount: 0,
      };
      cur.rechargeM3Yr += s.rechargeM3Yr;
      cur.costInr += s.costInr;
      cur.scoreSum += s.compositeScore;
      cur.scoredCount += 1;
      districtRollup.set(s.districtId, cur);
    }

    const hotspots = districts.map((d) => {
      const roll = districtRollup.get(d.id);
      return {
        id: d.id,
        name: d.name,
        state: d.state,
        slug: d.slug,
        lat: d.centroidLat,
        lng: d.centroidLng,
        waterBodyCount: d._count.waterBodies,
        scoredCount: roll?.scoredCount ?? 0,
        rechargeM3Yr: roll ? Math.round(roll.rechargeM3Yr) : 0,
        avgCompositeScore:
          roll && roll.scoredCount > 0 ? Math.round((roll.scoreSum / roll.scoredCount) * 10) / 10 : null,
        boundaryGeoJson: boundaryMap.get(d.id) ?? null,
      };
    });

    const topRecommendation = sortedScores[0] ?? null;

    const payload = {
      data: sortedScores.slice(0, 12),
      meta: { total: totalStructures, dbConnected: true },
      aggregates: {
        totalStructures,
        enrichedCount,
        validatedCount,
        scoredCount: sortedScores.length,
        monitoringCount,
        highPriorityCount,
        totalRechargeM3Yr: Math.round(totalRechargeM3Yr),
        totalCostInr: Math.round(totalCostInr),
        avgCostPerM3Inr,
        avgCompositeScore,
        lastExternalSyncAt: latestSyncRow?.fetchedAt.toISOString() ?? null,
        lastExternalProvider: latestSyncRow?.provider ?? null,
      },
      topRecommendation,
      hotspots,
      latestObservations: latestObservations.map((o) => ({
        id: o.id,
        waterBodyId: o.waterBodyId,
        waterBodyName: o.waterBody.name,
        sceneId: o.sceneId,
        acquiredAt: o.acquiredAt.toISOString(),
        cloudCoverPct: o.cloudCoverPct,
        ndwiMean: o.ndwiMean,
        ndviMean: o.ndviMean,
        waterSpreadM2: o.waterSpreadM2,
      })),
      latestValidations: latestValidations.map((v) => ({
        id: v.id,
        waterBodyId: v.waterBodyId,
        waterBodyName: v.waterBody.name,
        waterBodyType: v.waterBody.type,
        validatorName: v.validatorName,
        role: v.role,
        lat: v.lat,
        lng: v.lng,
        gpsAccuracyM: v.gpsAccuracyM,
        photoPath: v.photoPath,
        encroachmentFlag: v.encroachmentFlag,
        dependencyFlag: v.dependencyFlag,
        notes: v.notes,
        syncedAt: v.syncedAt.toISOString(),
      })),
      latestCertificates: latestCertificates.map((c) => ({
        certificateNo: c.certificateNo,
        sha256: c.sha256,
        waterBodyName: c.waterBody.name,
        issuedAt: c.issuedAt.toISOString(),
      })),
    };

    cachedOverview = { expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS, payload };
    return NextResponse.json(payload);
  } catch (err) {
    console.error("[/api/overview] Database query failed:", err);
    return NextResponse.json(emptyOverview(false));
  }
}
