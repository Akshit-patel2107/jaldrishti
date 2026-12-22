import { Prisma } from "@prisma/client";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HYDRO_FORMULA_VERSION } from "@/lib/hydro/recharge";
import { generateMrvCertificatePdf, type MrvEvidencePayload } from "@/lib/mrv/certificate";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { mrvCertificateRequestSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.MONITOR_AND_MRV);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = mrvCertificateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid certificate request", parsed.error.flatten());
  }

  const site = await prisma.waterBody.findUnique({
    where: { id: parsed.data.waterBodyId },
    include: { district: true },
  });
  if (!site) return apiError(404, "NOT_FOUND", "Water body not found");

  const run = parsed.data.monitoringRunId
    ? await prisma.monitoringRun.findUnique({ where: { id: parsed.data.monitoringRunId } })
    : await prisma.monitoringRun.findFirst({
        where: { waterBodyId: site.id },
        orderBy: { createdAt: "desc" },
      });

  if (!run) {
    return apiError(
      400,
      "MONITORING_RUN_REQUIRED",
      "Execute a Sentinel-2 MRV monitoring run before issuing an MRV certificate"
    );
  }

  const [baselineObs, currentObs, geomRows] = await Promise.all([
    prisma.waterIndexObservation.findUnique({
      where: { waterBodyId_sceneId: { waterBodyId: site.id, sceneId: run.baselineSceneId } },
    }),
    prisma.waterIndexObservation.findUnique({
      where: { waterBodyId_sceneId: { waterBodyId: site.id, sceneId: run.currentSceneId } },
    }),
    prisma.$queryRaw<Array<{ geojson: string | null }>>`
      SELECT ST_AsGeoJSON(geometry) AS geojson FROM "WaterBody" WHERE id = ${site.id}
    `,
  ]);

  if (!baselineObs || !currentObs) {
    return apiError(422, "MISSING_SCENE_EVIDENCE", "Sentinel scene records missing for monitoring run");
  }

  const geometrySha256 = crypto
    .createHash("sha256")
    .update(geomRows[0]?.geojson ?? `${site.lat},${site.lng}`)
    .digest("hex");

  const certificateNo = `JD-MRV-${new Date().getUTCFullYear()}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const issuedAt = new Date().toISOString();
  const payload: MrvEvidencePayload = {
    certificateNo,
    waterBodyId: site.id,
    waterBodyName: site.name,
    districtName: site.district.name,
    state: site.state,
    type: site.type,
    geometrySha256,
    formulaVersion: HYDRO_FORMULA_VERSION,
    baselineScene: {
      sceneId: baselineObs.sceneId,
      acquiredAt: baselineObs.acquiredAt.toISOString(),
      cloudCoverPct: baselineObs.cloudCoverPct,
      ndwiMean: baselineObs.ndwiMean,
      ndviMean: baselineObs.ndviMean,
      waterSpreadM2: baselineObs.waterSpreadM2,
      sampleCount: baselineObs.sampleCount,
      assetsJson: baselineObs.assetsJson as Record<string, unknown>,
    },
    currentScene: {
      sceneId: currentObs.sceneId,
      acquiredAt: currentObs.acquiredAt.toISOString(),
      cloudCoverPct: currentObs.cloudCoverPct,
      ndwiMean: currentObs.ndwiMean,
      ndviMean: currentObs.ndviMean,
      waterSpreadM2: currentObs.waterSpreadM2,
      sampleCount: currentObs.sampleCount,
      assetsJson: currentObs.assetsJson as Record<string, unknown>,
    },
    deltas: {
      deltaNdwi: run.deltaNdwi,
      deltaNdvi: run.deltaNdvi,
      deltaWaterSpreadM2: run.deltaWaterSpreadM2,
      estimatedRechargeDeltaM3Yr: run.estimatedRechargeDeltaM3Yr,
    },
    issuedByUserId: auth.user.id,
    issuedAt,
  };

  const baseOrigin = req.nextUrl.origin;
  // Compute sha256 first via generator
  const { sha256, pdfPath } = await generateMrvCertificatePdf({
    payload,
    verificationUrl: `${baseOrigin}/verify/pending`,
  });

  const verificationUrl = `/verify/${sha256}`;
  // Re-render final PDF with exact verification URL in QR code
  await generateMrvCertificatePdf({
    payload,
    verificationUrl: `${baseOrigin}${verificationUrl}`,
  });

  const cert = await prisma.mrvCertificate.create({
    data: {
      waterBodyId: site.id,
      monitoringRunId: run.id,
      certificateNo,
      canonicalPayloadJson: payload as unknown as Prisma.InputJsonValue,
      sha256,
      issuedByUserId: auth.user.id,
      issuedAt: new Date(issuedAt),
      pdfPath,
      verificationUrl,
    },
  });

  await recordAuditLog({
    userId: auth.user.id,
    action: "MRV_CERTIFICATE_ISSUED",
    entityType: "MrvCertificate",
    entityId: cert.id,
    meta: { certificateNo, sha256, waterBodyId: site.id },
    ip: extractClientIp(req),
  });

  return NextResponse.json({ certificate: cert }, { status: 201 });
}
