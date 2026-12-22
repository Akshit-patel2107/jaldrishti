import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { getMissingRequiredHydroFields } from "@/lib/hydro/recharge";
import { apiError } from "@/lib/rbac";
import { waterBodyFilterSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 20_000;
const responseCache = new Map<string, { expiresAt: number; body: unknown }>();

interface WaterBodySqlRow {
  id: string;
  osmId: string | null;
  source: string;
  sourceUrl: string;
  name: string;
  localName: string | null;
  type: string;
  state: string;
  districtId: string;
  districtName: string;
  lat: number;
  lng: number;
  areaM2: number;
  catchmentAreaM2: number | null;
  elevationM: number | null;
  slopePct: number | null;
  soilHsg: string | null;
  soilTextureClass: string | null;
  rainfallMmYr: number | null;
  siltationPct: number | null;
  encroachmentPct: number | null;
  structuralCondition: number | null;
  communityDependency: number | null;
  status: string;
  lastSentinelSceneId: string | null;
  lastSentinelDate: Date | null;
  lastNdwi: number | null;
  lastNdvi: number | null;
  lastWaterSpreadM2: number | null;
  jrcHistoricalOccurrencePct: number | null;
  jrcSeasonality: number | null;
  geojson: string | null;
  verifiedPhotoUrl: string | null;
  verifiedAt: Date | null;
  upstreamCount: number;
  downstreamCount: number;
  complaintCount: number;
  rechargeM3Yr: number | null;
  costInr: number | null;
  costPerM3Inr: number | null;
  rechargePotentialScore: number | null;
  costEfficiencyScore: number | null;
  feasibilityScore: number | null;
  communityScore: number | null;
  encroachmentRiskScore: number | null;
  compositeScore: number | null;
  rankInDistrict: number | null;
  formulaVersion: string | null;
  computedAt: Date | null;
}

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

  const cacheKey = req.nextUrl.search || "__default__";
  const skipCache = req.nextUrl.searchParams.get("fresh") === "1";
  if (!skipCache) {
    const hit = responseCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return NextResponse.json(hit.body);
    }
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
    let west: number | null = null;
    let south: number | null = null;
    let east: number | null = null;
    let north: number | null = null;
    if (bbox) {
      const parts = bbox.split(",").map(Number);
      if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
        [west, south, east, north] = parts as [number, number, number, number];
      }
    }

    const [rows, districts, recentValidations] = await Promise.all([
      prisma.$queryRaw<WaterBodySqlRow[]>`
        SELECT
          w."id",
          w."osmId",
          w."source"::text AS "source",
          w."sourceUrl",
          w."name",
          w."localName",
          w."type"::text AS "type",
          w."state",
          w."districtId",
          d."name" AS "districtName",
          w."lat",
          w."lng",
          w."areaM2",
          w."catchmentAreaM2",
          w."elevationM",
          w."slopePct",
          w."soilHsg",
          w."soilTextureClass",
          w."rainfallMmYr",
          w."siltationPct",
          w."encroachmentPct",
          w."structuralCondition",
          w."communityDependency",
          w."status"::text AS "status",
          w."lastSentinelSceneId",
          w."lastSentinelDate",
          w."lastNdwi",
          w."lastNdvi",
          w."lastWaterSpreadM2",
          w."jrcHistoricalOccurrencePct",
          w."jrcSeasonality",
          ST_AsGeoJSON(w."geometry") AS "geojson",
          cv."photoPath" AS "verifiedPhotoUrl",
          cv."syncedAt" AS "verifiedAt",
          COALESCE(up."cnt", 0)::int AS "upstreamCount",
          COALESCE(dn."cnt", 0)::int AS "downstreamCount",
          COALESCE(cp."cnt", 0)::int AS "complaintCount",
          sc."rechargeM3Yr",
          sc."costInr",
          sc."costPerM3Inr",
          sc."rechargePotentialScore",
          sc."costEfficiencyScore",
          sc."feasibilityScore",
          sc."communityScore",
          sc."encroachmentRiskScore",
          sc."compositeScore",
          sc."rankInDistrict",
          sc."formulaVersion",
          sc."computedAt"
        FROM "WaterBody" w
        JOIN "District" d ON d."id" = w."districtId"
        LEFT JOIN LATERAL (
          SELECT
            s."rechargeM3Yr",
            s."costInr",
            s."costPerM3Inr",
            s."rechargePotentialScore",
            s."costEfficiencyScore",
            s."feasibilityScore",
            s."communityScore",
            s."encroachmentRiskScore",
            s."compositeScore",
            s."rankInDistrict",
            s."formulaVersion",
            s."computedAt"
          FROM "ScoreSnapshot" s
          WHERE s."waterBodyId" = w."id"
          ORDER BY s."computedAt" DESC
          LIMIT 1
        ) sc ON TRUE
        LEFT JOIN LATERAL (
          SELECT v."photoPath", v."syncedAt"
          FROM "CommunityValidation" v
          WHERE v."waterBodyId" = w."id"
          ORDER BY v."syncedAt" DESC
          LIMIT 1
        ) cv ON TRUE
        LEFT JOIN (
          SELECT "downstreamId", COUNT(*) AS "cnt"
          FROM "CascadeLink"
          GROUP BY "downstreamId"
        ) up ON up."downstreamId" = w."id"
        LEFT JOIN (
          SELECT "upstreamId", COUNT(*) AS "cnt"
          FROM "CascadeLink"
          GROUP BY "upstreamId"
        ) dn ON dn."upstreamId" = w."id"
        LEFT JOIN (
          SELECT "waterBodyId", COUNT(*) AS "cnt"
          FROM "Complaint"
          WHERE "waterBodyId" IS NOT NULL
          GROUP BY "waterBodyId"
        ) cp ON cp."waterBodyId" = w."id"
        WHERE (${districtId ?? null}::text IS NULL OR w."districtId" = ${districtId ?? null})
          AND (${type ?? null}::text IS NULL OR w."type"::text = ${type ?? null})
          AND (${status ?? null}::text IS NULL OR w."status"::text = ${status ?? null})
          AND (${west}::double precision IS NULL OR (w."lng" >= ${west} AND w."lng" <= ${east} AND w."lat" >= ${south} AND w."lat" <= ${north}))
        ORDER BY sc."compositeScore" DESC NULLS LAST, w."areaM2" DESC, w."updatedAt" DESC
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
        orderBy: [{ waterBodies: { _count: "desc" } }, { name: "asc" }],
      }),
      prisma.communityValidation.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        include: {
          waterBody: { select: { id: true, name: true } },
        },
      }),
    ]);

    const enriched = rows
      .map((w) => {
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

        let geometryGeoJson: GeoJSON.Geometry | null = null;
        if (w.geojson) {
          try {
            geometryGeoJson = JSON.parse(w.geojson) as GeoJSON.Geometry;
          } catch {
            geometryGeoJson = null;
          }
        }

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
          districtName: w.districtName,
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
          lastSentinelDate: w.lastSentinelDate ? new Date(w.lastSentinelDate).toISOString() : null,
          verifiedPhotoUrl: w.verifiedPhotoUrl,
          verifiedAt: w.verifiedAt ? new Date(w.verifiedAt).toISOString() : null,
          lastNdwi: w.lastNdwi,
          lastNdvi: w.lastNdvi,
          lastWaterSpreadM2: w.lastWaterSpreadM2,
          jrcHistoricalOccurrencePct: w.jrcHistoricalOccurrencePct,
          jrcSeasonality: w.jrcSeasonality,
          geometryGeoJson,
          confidenceTag:
            w.lastSentinelSceneId || w.jrcHistoricalOccurrencePct !== null
              ? ("OBSERVED_SATELLITE" as const)
              : ("MODELLED_ESTIMATE" as const),
          cascadeCount: w.upstreamCount + w.downstreamCount,
          upstreamCount: w.upstreamCount,
          downstreamCount: w.downstreamCount,
          complaintCount: w.complaintCount,
          enrichmentComplete: missingFields.length === 0,
          missingFields,
          latestScore:
            w.compositeScore !== null && w.rechargeM3Yr !== null && w.costInr !== null && w.costPerM3Inr !== null
              ? {
                  rechargeM3Yr: w.rechargeM3Yr,
                  costInr: w.costInr,
                  costPerM3Inr: w.costPerM3Inr,
                  rechargePotentialScore: w.rechargePotentialScore ?? 0,
                  costEfficiencyScore: w.costEfficiencyScore ?? 0,
                  feasibilityScore: w.feasibilityScore ?? 0,
                  communityScore: w.communityScore ?? 0,
                  encroachmentRiskScore: w.encroachmentRiskScore ?? 0,
                  compositeScore: w.compositeScore,
                  rankInDistrict: w.rankInDistrict,
                  formulaVersion: w.formulaVersion ?? "HYDRO_V1_2026",
                  computedAt: w.computedAt ? new Date(w.computedAt).toISOString() : new Date().toISOString(),
                }
              : null,
        };
      })
      .filter((item) => {
        if (enrichmentComplete === "true" && !item.enrichmentComplete) return false;
        if (enrichmentComplete === "false" && item.enrichmentComplete) return false;
        if (minScore !== undefined && (!item.latestScore || item.latestScore.compositeScore < minScore)) {
          return false;
        }
        if (maxCost !== undefined && (!item.latestScore || item.latestScore.costInr > maxCost)) {
          return false;
        }
        return true;
      });

    const total = enriched.length;
    const start = (page - 1) * pageSize;
    const items = enriched.slice(start, start + pageSize);

    const payload = {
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
    };

    responseCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, body: payload });
    return NextResponse.json(payload);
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
