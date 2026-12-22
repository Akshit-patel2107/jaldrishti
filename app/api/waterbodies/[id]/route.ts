import { MeasurementKind, Prisma, WaterBodyStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getMissingRequiredHydroFields } from "@/lib/hydro/recharge";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { recomputeDistrictScores } from "@/lib/services/scoringService";
import { siteSurveySchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const site = await prisma.waterBody.findUnique({
    where: { id: context.params.id },
    include: {
      district: true,
      scoreSnapshots: { take: 1, orderBy: { computedAt: "desc" } },
      observations: { take: 20, orderBy: { acquiredAt: "desc" } },
      validations: { take: 20, orderBy: { createdAt: "desc" } },
      measurements: { take: 20, orderBy: { measuredAt: "desc" } },
      monitoringRuns: { take: 10, orderBy: { createdAt: "desc" } },
      mrvCertificates: { take: 10, orderBy: { issuedAt: "desc" } },
    },
  });

  if (!site) {
    return apiError(404, "NOT_FOUND", "Water body not found");
  }

  const geomRows = await prisma.$queryRaw<Array<{ geojson: string | null }>>`
    SELECT ST_AsGeoJSON(geometry) AS geojson FROM "WaterBody" WHERE id = ${site.id}
  `;

  const missingFields = getMissingRequiredHydroFields({
    areaM2: site.areaM2,
    catchmentAreaM2: site.catchmentAreaM2,
    slopePct: site.slopePct,
    soilHsg: site.soilHsg,
    rainfallMmYr: site.rainfallMmYr,
    siltationPct: site.siltationPct,
    encroachmentPct: site.encroachmentPct,
    structuralCondition: site.structuralCondition,
    communityDependency: site.communityDependency,
  });

  const [assumptions, unitRates] = await Promise.all([
    prisma.planningAssumption.findMany({ orderBy: { key: "asc" } }),
    prisma.unitRate.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
  ]);

  return NextResponse.json({
    waterBody: {
      ...site,
      district: {
        id: site.district.id,
        name: site.district.name,
        state: site.district.state,
        slug: site.district.slug,
      },
      geometryGeoJson: geomRows[0]?.geojson ? JSON.parse(geomRows[0].geojson) : null,
      missingFields,
      enrichmentComplete: missingFields.length === 0,
      latestScore: site.scoreSnapshots[0] ?? null,
    },
    assumptions,
    unitRates,
  });
}

/**
 * Record real field survey measurements (siltation, encroachment, condition, dependency, groundwater depth)
 * and trigger deterministic cohort score recomputation.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.VALIDATE_FIELD);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = siteSurveySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid survey measurement", parsed.error.flatten());
  }

  const site = await prisma.waterBody.findUnique({ where: { id: context.params.id } });
  if (!site) return apiError(404, "NOT_FOUND", "Water body not found");

  const d = parsed.data;
  const now = new Date();

  const updated = await prisma.waterBody.update({
    where: { id: site.id },
    data: {
      ...(d.siltationPct !== undefined ? { siltationPct: d.siltationPct } : {}),
      ...(d.encroachmentPct !== undefined ? { encroachmentPct: d.encroachmentPct } : {}),
      ...(d.structuralCondition !== undefined ? { structuralCondition: d.structuralCondition } : {}),
      ...(d.communityDependency !== undefined ? { communityDependency: d.communityDependency } : {}),
      ...(d.groundwaterDepthPreM !== undefined
        ? { groundwaterDepthPreM: d.groundwaterDepthPreM }
        : {}),
      ...(site.status === WaterBodyStatus.DETECTED || site.status === WaterBodyStatus.ENRICHED
        ? { status: WaterBodyStatus.VALIDATED }
        : {}),
    },
  });

  await prisma.siteMeasurement.create({
    data: {
      waterBodyId: site.id,
      kind: MeasurementKind.STRUCTURAL_ASSESSMENT,
      valueJson: d as unknown as Prisma.InputJsonValue,
      source: d.source,
      measuredAt: now,
      enteredByUserId: auth.user.id,
    },
  });

  await recordAuditLog({
    userId: auth.user.id,
    action: "SITE_SURVEY_RECORDED",
    entityType: "WaterBody",
    entityId: site.id,
    meta: d,
    ip: extractClientIp(req),
  });

  const recompute = await recomputeDistrictScores(site.districtId);

  return NextResponse.json({ waterBody: updated, recompute });
}
