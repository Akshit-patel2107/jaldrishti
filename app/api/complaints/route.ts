import { ComplaintCategory, ComplaintStatus, UserRole } from "@prisma/client";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { complaintCreateSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ complaints: [], validators: [], dbConnected: false });
  }
  try {
    const [complaints, validators] = await Promise.all([
      prisma.complaint.findMany({
        take: 50,
        orderBy: { createdAt: "desc" },
        include: {
          waterBody: { select: { id: true, name: true, type: true } },
          citizen: { select: { id: true, name: true, role: true } },
          assignedValidator: { select: { id: true, name: true, role: true } },
          events: {
            orderBy: { createdAt: "asc" },
            include: { actor: { select: { name: true, role: true } } },
          },
        },
      }),
      prisma.user.findMany({
        where: { role: UserRole.FIELD_VALIDATOR, isActive: true },
        select: { id: true, name: true, email: true },
      }),
    ]);

    return NextResponse.json({ complaints, validators, dbConnected: true });
  } catch (err) {
    console.error("[/api/complaints] GET failed:", err);
    return NextResponse.json({ complaints: [], validators: [], dbConnected: false });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.COMPLAINT_SUBMIT);
  if (auth.error) return auth.error;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return apiError(400, "INVALID_FORM_DATA", "Expected multipart/form-data");
  }

  const rawPayload = {
    waterBodyId: formData.get("waterBodyId") ? String(formData.get("waterBodyId")) : null,
    title: String(formData.get("title") ?? ""),
    description: String(formData.get("description") ?? ""),
    category: String(formData.get("category") ?? ComplaintCategory.OTHER),
    lat: Number(formData.get("lat")),
    lng: Number(formData.get("lng")),
    gpsAccuracyM: Number(formData.get("gpsAccuracyM") ?? 25),
    idempotencyKey: String(formData.get("idempotencyKey") ?? ""),
  };

  const parsed = complaintCreateSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid complaint submission", parsed.error.flatten());
  }
  const d = parsed.data;

  const existing = await prisma.complaint.findUnique({
    where: { idempotencyKey: d.idempotencyKey },
  });
  if (existing) {
    return NextResponse.json({ complaint: existing, idempotentHit: true });
  }

  const photoFile = formData.get("photo");
  if (!(photoFile instanceof File)) {
    return apiError(400, "PHOTO_REQUIRED", "Site evidence photo (JPEG/PNG/WebP) is required");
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
  const safeFilename = `cmp-${crypto.randomUUID()}.${ext}`;
  const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? "./public/uploads");
  await fs.mkdir(uploadRoot, { recursive: true });
  await fs.writeFile(path.join(uploadRoot, safeFilename), photoBuffer);
  const photoPublicPath = `/uploads/${safeFilename}`;

  const complaint = await prisma.complaint.create({
    data: {
      waterBodyId: d.waterBodyId ?? null,
      citizenId: auth.user.id,
      title: d.title,
      description: d.description,
      category: d.category,
      photoPath: photoPublicPath,
      photoSha256,
      lat: d.lat,
      lng: d.lng,
      gpsAccuracyM: d.gpsAccuracyM,
      status: ComplaintStatus.SUBMITTED,
      idempotencyKey: d.idempotencyKey,
      events: {
        create: {
          actorId: auth.user.id,
          actorRole: auth.user.role,
          fromStatus: null,
          toStatus: ComplaintStatus.SUBMITTED,
          note: `Complaint filed (${d.category}) at ${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}`,
          photoPath: photoPublicPath,
          lat: d.lat,
          lng: d.lng,
        },
      },
    },
    include: { events: true },
  });

  await recordAuditLog({
    userId: auth.user.id,
    action: "COMPLAINT_SUBMITTED",
    entityType: "Complaint",
    entityId: complaint.id,
    meta: { category: d.category, photoSha256 },
    ip: extractClientIp(req),
  });

  return NextResponse.json({ complaint }, { status: 201 });
}
