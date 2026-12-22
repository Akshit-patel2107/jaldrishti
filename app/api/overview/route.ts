import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [
      totalStructures,
      enrichedCount,
      validatedCount,
      districts,
      latestScores,
      latestObservations,
      latestValidations,
      latestSyncRow,
    ] = await Promise.all([
      prisma.waterBody.count(),
      prisma.waterBody.count({ where: { status: { not: "DETECTED" } } }),
      prisma.waterBody.count({
        where: { status: { in: ["VALIDATED", "PLANNED", "RESTORED", "MONITORING"] } },
      }),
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
      prisma.$queryRaw<
        Array<{
          waterBodyId: string;
          name: string;
          type: string;
          districtId: string;
          districtName: string;
          state: string;
          areaM2: number;
          catchmentAreaM2: number | null;
          elevationM: number | null;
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
          w."areaM2",
          w."catchmentAreaM2",
          w."elevationM",
          s."rechargeM3Yr",
          s."costInr",
          s."costPerM3Inr",
          s."compositeScore"
        FROM "ScoreSnapshot" s
        JOIN "WaterBody" w ON w.id = s."waterBodyId"
        JOIN "District" d ON d.id = w."districtId"
        ORDER BY s."waterBodyId", s."computedAt" DESC
      `,
      prisma.waterIndexObservation.findMany({
        take: 12,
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
      prisma.externalFetchCache.findFirst({
        orderBy: { fetchedAt: "desc" },
        select: { fetchedAt: true, provider: true },
      }),
    ]);

    const sortedScores = [...latestScores].sort((a, b) => b.compositeScore - a.compositeScore);
    const totalRechargeM3Yr = sortedScores.reduce((acc, s) => acc + s.rechargeM3Yr, 0);
    const totalCostInr = sortedScores.reduce((acc, s) => acc + s.costInr, 0);
    const avgCostPerM3Inr =
      totalRechargeM3Yr > 0 ? Math.round((totalCostInr / totalRechargeM3Yr) * 100) / 100 : null;
    const avgCompositeScore =
      sortedScores.length > 0
        ? Math.round(
            (sortedScores.reduce((acc, s) => acc + s.compositeScore, 0) / sortedScores.length) * 10
          ) / 10
        : null;

    // Group district hotspots from real scored cohorts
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
      };
    });

    const topRecommendation = sortedScores[0] ?? null;

    return NextResponse.json({
      aggregates: {
        totalStructures,
        enrichedCount,
        validatedCount,
        scoredCount: sortedScores.length,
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
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load overview metrics";
    return NextResponse.json(
      { error: { code: "OVERVIEW_ERROR", message } },
      { status: 500 }
    );
  }
}
