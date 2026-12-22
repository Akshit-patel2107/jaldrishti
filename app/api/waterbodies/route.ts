import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { getMissingRequiredHydroFields } from "@/lib/hydro/recharge";
import { apiError } from "@/lib/rbac";
import { waterBodyFilterSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const paramsObj = Object.fromEntries(req.nextUrl.searchParams.entries());
  const parsed = waterBodyFilterSchema.safeParse(paramsObj);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid query filters", parsed.error.flatten());
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      data: [],
      items: [],
      total: 0,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
      totalPages: 1,
      districts: [],
      recentValidations: [],
      meta: { total: 0, dbConnected: false },
    });
  }

  const {
    districtId,
    type,
    status,
    minScore,
    maxCost,
    enrichmentComplete,
    bbox,
    page,
    pageSize,
  } = parsed.data;

  try {
    const where: Prisma.WaterBodyWhereInput = {};
    if (districtId) where.districtId = districtId;
    if (type) where.type = type;
    if (status) where.status = status;

    if (bbox) {
      const parts = bbox.split(",").map(Number);
      if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
        const [west, south, east, north] = parts as [number, number, number, number];
        where.lng = { gte: west, lte: east };
        where.lat = { gte: south, lte: north };
      }
    }

    const rows = await prisma.waterBody.findMany({
      where,
      include: {
        district: { select: { id: true, name: true, state: true, slug: true } },
        scoreSnapshots: {
          take: 1,
          orderBy: { computedAt: "desc" },
        },
        validations: {
          take: 1,
          orderBy: { syncedAt: "desc" },
          select: { photoPath: true, syncedAt: true },
        },
        _count: {
          select: {
            upstreamLinks: true,
            downstreamLinks: true,
            complaints: true,
          },
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    });

    const [districts, recentValidations, geomRows] = await Promise.all([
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
        orderBy: [{ waterBodies: { _count: "desc" } }, { name: "asc" }],
      }),
      prisma.communityValidation.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        include: {
          waterBody: { select: { id: true, name: true } },
        },
      }),
      rows.length > 0
        ? prisma.$queryRaw<Array<{ id: string; geojson: string | null }>>`
            SELECT id, ST_AsGeoJSON(geometry) AS geojson
            FROM "WaterBody"
            WHERE id = ANY(${rows.map((r) => r.id)}::text[])
          `
        : Promise.resolve([]),
    ]);

    const geomById = new Map<string, GeoJSON.Geometry>();
    for (const g of geomRows) {
      if (g.geojson) {
        try {
          geomById.set(g.id, JSON.parse(g.geojson) as GeoJSON.Geometry);
        } catch {
          // ignore malformed geometry string
        }
      }
    }

    const enriched = rows
      .map((w) => {
        const latestScore = w.scoreSnapshots[0] ?? null;
        const missingFields = getMissingRequiredHydroFields({
          areaM2: w.areaM2,
          catchmentAreaM2: w.catchmentAreaM2,
          slopePct: w.slopePct,
          soilHsg: w.soilHsg,
          rainfallMmYr: w.rainfallMmYr,
          siltationPct: w.siltationPct,
          encroachmentPct: w.encroachmentPct,
          structuralCondition: w.structuralCondition,
          communityDependency: w.communityDependency,
        });

        return {
          id: w.id,
          osmId: w.osmId,
          source: w.source,
          sourceUrl: w.sourceUrl,
          name: w.name,
          localName: w.localName,
          type: w.type,
          state: w.state,
          districtId: w.districtId,
          districtName: w.district.name,
          lat: w.lat,
          lng: w.lng,
          areaM2: w.areaM2,
          catchmentAreaM2: w.catchmentAreaM2,
          elevationM: w.elevationM,
          slopePct: w.slopePct,
          soilHsg: w.soilHsg,
          soilTextureClass: w.soilTextureClass,
          rainfallMmYr: w.rainfallMmYr,
          siltationPct: w.siltationPct,
          encroachmentPct: w.encroachmentPct,
          structuralCondition: w.structuralCondition,
          communityDependency: w.communityDependency,
          status: w.status,
          lastSentinelSceneId: w.lastSentinelSceneId,
          lastSentinelDate: w.lastSentinelDate?.toISOString() ?? null,
          verifiedPhotoUrl: w.validations[0]?.photoPath ?? null,
          verifiedAt: w.validations[0]?.syncedAt.toISOString() ?? null,
          lastNdwi: w.lastNdwi,
          lastNdvi: w.lastNdvi,
          lastWaterSpreadM2: w.lastWaterSpreadM2,
          jrcHistoricalOccurrencePct: w.jrcHistoricalOccurrencePct,
          jrcSeasonality: w.jrcSeasonality,
          geometryGeoJson: geomById.get(w.id) ?? null,
          confidenceTag:
            w.lastSentinelSceneId || w.jrcHistoricalOccurrencePct !== null
              ? ("OBSERVED_SATELLITE" as const)
              : ("MODELLED_ESTIMATE" as const),
          cascadeCount: w._count.upstreamLinks + w._count.downstreamLinks,
          upstreamCount: w._count.upstreamLinks,
          downstreamCount: w._count.downstreamLinks,
          complaintCount: w._count.complaints,
          enrichmentComplete: missingFields.length === 0,
          missingFields,
          latestScore: latestScore
            ? {
                rechargeM3Yr: latestScore.rechargeM3Yr,
                costInr: latestScore.costInr,
                costPerM3Inr: latestScore.costPerM3Inr,
                rechargePotentialScore: latestScore.rechargePotentialScore,
                costEfficiencyScore: latestScore.costEfficiencyScore,
                feasibilityScore: latestScore.feasibilityScore,
                communityScore: latestScore.communityScore,
                encroachmentRiskScore: latestScore.encroachmentRiskScore,
                compositeScore: latestScore.compositeScore,
                rankInDistrict: latestScore.rankInDistrict,
                formulaVersion: latestScore.formulaVersion,
                computedAt: latestScore.computedAt.toISOString(),
              }
            : null,
        };
      })
      .filter((item) => {
        if (enrichmentComplete === "true" && !item.enrichmentComplete) return false;
        if (enrichmentComplete === "false" && item.enrichmentComplete) return false;
        if (
          minScore !== undefined &&
          (!item.latestScore || item.latestScore.compositeScore < minScore)
        ) {
          return false;
        }
        if (maxCost !== undefined && (!item.latestScore || item.latestScore.costInr > maxCost)) {
          return false;
        }
        return true;
      });

    enriched.sort((a, b) => {
      const sa = a.latestScore?.compositeScore ?? -1;
      const sb = b.latestScore?.compositeScore ?? -1;
      if (sb !== sa) return sb - sa;
      return b.areaM2 - a.areaM2;
    });

    const total = enriched.length;
    const start = (page - 1) * pageSize;
    const items = enriched.slice(start, start + pageSize);

    return NextResponse.json({
      data: items,
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      districts,
      recentValidations: recentValidations.map((v) => ({
        id: v.id,
        waterBodyId: v.waterBodyId,
        waterBodyName: v.waterBody.name,
        validatorName: v.validatorName,
        role: v.role,
        syncedAt: v.syncedAt.toISOString(),
      })),
      meta: { total, dbConnected: true },
    });
  } catch (err) {
    console.error("[/api/waterbodies] Query failed:", err);
    return NextResponse.json({
      data: [],
      items: [],
      total: 0,
      page,
      pageSize,
      totalPages: 1,
      districts: [],
      recentValidations: [],
      meta: { total: 0, dbConnected: false },
    });
  }
}
