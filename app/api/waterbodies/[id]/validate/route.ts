import { MeasurementKind, Prisma, ValidatorRole, WaterBodyStatus } from "@prisma/client";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { recomputeDistrictScores } from "@/lib/services/scoringService";
import { validationPayloadSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

function detectImageExtension(buf: Buffer): "jpg" | "png" | "webp" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export async function POST(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.VALIDATE_FIELD);
  if (auth.error) return auth.error;

  const waterBodyId = context.params.id;
  const site = await prisma.waterBody.findUnique({ where: { id: waterBodyId } });
  if (!site) {
    return apiError(404, "NOT_FOUND", "Water body not found");
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return apiError(400, "INVALID_FORM_DATA", "Expected multipart/form-data");
  }

  const rawPayload = {
    validatorName: String(formData.get("validatorName") ?? auth.user.name),
    role: String(formData.get("role") ?? ValidatorRole.GOVT),
    lat: Number(formData.get("lat")),
    lng: Number(formData.get("lng")),
    gpsAccuracyM: Number(formData.get("gpsAccuracyM")),
    encroachmentFlag: String(formData.get("encroachmentFlag")) === "true",
    dependencyFlag: String(formData.get("dependencyFlag")) === "true",
    siltationObservedPct:
      formData.get("siltationObservedPct") !== null &&
      String(formData.get("siltationObservedPct")).trim() !== ""
        ? Number(formData.get("siltationObservedPct"))
        : null,
    encroachmentObservedPct:
      formData.get("encroachmentObservedPct") !== null &&
      String(formData.get("encroachmentObservedPct")).trim() !== ""
        ? Number(formData.get("encroachmentObservedPct"))
        : null,
    structuralCondition:
      formData.get("structuralCondition") !== null &&
      String(formData.get("structuralCondition")).trim() !== ""
        ? Number(formData.get("structuralCondition"))
        : undefined,
    communityDependency:
      formData.get("communityDependency") !== null &&
      String(formData.get("communityDependency")).trim() !== ""
        ? Number(formData.get("communityDependency"))
        : undefined,
    notes: String(formData.get("notes") ?? ""),
    submittedOfflineAt: String(formData.get("submittedOfflineAt") ?? new Date().toISOString()),
    idempotencyKey: String(formData.get("idempotencyKey") ?? ""),
  };

  const parsed = validationPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid validation submission", parsed.error.flatten());
  }
  const d = parsed.data;

  // Idempotency guard
  const existing = await prisma.communityValidation.findUnique({
    where: { idempotencyKey: d.idempotencyKey },
  });
  if (existing) {
    return NextResponse.json({
      validation: existing,
      idempotentHit: true,
    });
  }

  const photoFile = formData.get("photo");
  if (!(photoFile instanceof File)) {
    return apiError(400, "PHOTO_REQUIRED", "Field verification photo (JPEG/PNG/WebP) is required");
  }
  if (photoFile.size <= 0 || photoFile.size > MAX_PHOTO_BYTES) {
    return apiError(400, "INVALID_PHOTO_SIZE", "Photo must be between 1 byte and 10 MB");
  }

  const photoBuffer = Buffer.from(await photoFile.arrayBuffer());
  const ext = detectImageExtension(photoBuffer);
  if (!ext) {
    return apiError(415, "UNSUPPORTED_MEDIA_TYPE", "Photo must be a valid JPEG, PNG, or WebP file");
  }

  const photoSha256 = crypto.createHash("sha256").update(photoBuffer).digest("hex");
  const safeFilename = `${crypto.randomUUID()}.${ext}`;
  const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? "./public/uploads");
  await fs.mkdir(uploadRoot, { recursive: true });
  const destPath = path.join(uploadRoot, safeFilename);
  const relDest = path.relative(uploadRoot, destPath);
  if (relDest.startsWith("..") || path.isAbsolute(relDest)) {
    return apiError(400, "INVALID_PATH", "Invalid storage path");
  }
  await fs.writeFile(destPath, photoBuffer);

  const photoPublicPath = `/uploads/${safeFilename}`;

  const validation = await prisma.communityValidation.create({
    data: {
      waterBodyId: site.id,
      validatorUserId: auth.user.id,
      validatorName: d.validatorName,
      role: d.role,
      lat: d.lat,
      lng: d.lng,
      gpsAccuracyM: d.gpsAccuracyM,
      photoPath: photoPublicPath,
      photoSha256,
      encroachmentFlag: d.encroachmentFlag,
      dependencyFlag: d.dependencyFlag,
      siltationObservedPct: d.siltationObservedPct ?? null,
      notes: d.notes,
      submittedOfflineAt: new Date(d.submittedOfflineAt),
      idempotencyKey: d.idempotencyKey,
    },
  });

  const inferredEncroachmentPct =
    d.encroachmentObservedPct ?? (site.encroachmentPct ?? (d.encroachmentFlag ? 25 : 5));
  const inferredDependency =
    d.communityDependency ?? (site.communityDependency ?? (d.dependencyFlag ? 4 : 2));

  await prisma.waterBody.update({
    where: { id: site.id },
    data: {
      ...(d.siltationObservedPct !== null && d.siltationObservedPct !== undefined
        ? { siltationPct: d.siltationObservedPct }
        : {}),
      encroachmentPct: inferredEncroachmentPct,
      ...(d.structuralCondition !== undefined
        ? { structuralCondition: d.structuralCondition }
        : {}),
      communityDependency: inferredDependency,
      ...(site.status === WaterBodyStatus.DETECTED || site.status === WaterBodyStatus.ENRICHED
        ? { status: WaterBodyStatus.VALIDATED }
        : {}),
    },
  });

  await prisma.siteMeasurement.create({
    data: {
      waterBodyId: site.id,
      kind: MeasurementKind.COMMUNITY_VALIDATION,
      valueJson: {
        validationId: validation.id,
        siltationObservedPct: d.siltationObservedPct,
        encroachmentPct: inferredEncroachmentPct,
        structuralCondition: d.structuralCondition,
        communityDependency: inferredDependency,
        photoSha256,
      } as Prisma.InputJsonValue,
      source: `Community Validation (${d.role}: ${d.validatorName})`,
      measuredAt: new Date(d.submittedOfflineAt),
      enteredByUserId: auth.user.id,
    },
  });

  await recordAuditLog({
    userId: auth.user.id,
    action: "COMMUNITY_VALIDATION_SUBMITTED",
    entityType: "CommunityValidation",
    entityId: validation.id,
    meta: { waterBodyId: site.id, photoSha256, idempotencyKey: d.idempotencyKey },
    ip: extractClientIp(req),
  });

  const recompute = await recomputeDistrictScores(site.districtId);

  return NextResponse.json(
    {
      validation,
      recompute,
    },
    { status: 201 }
  );
}
