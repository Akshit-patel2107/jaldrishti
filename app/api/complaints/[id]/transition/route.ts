import { ComplaintStatus, UserRole } from "@prisma/client";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { getCurrentUser, verifyCsrfOrigin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { apiError } from "@/lib/rbac";
import { complaintTransitionSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

const ALLOWED_TRANSITIONS: Record<
  ComplaintStatus,
  Array<{ to: ComplaintStatus; roles: UserRole[] }>
> = {
  SUBMITTED: [
    {
      to: ComplaintStatus.VERIFIED,
      roles: [UserRole.OFFICIAL, UserRole.GOVT_PLANNER, UserRole.ADMIN],
    },
  ],
  VERIFIED: [
    {
      to: ComplaintStatus.ASSIGNED,
      roles: [UserRole.OFFICIAL, UserRole.GOVT_PLANNER, UserRole.ADMIN],
    },
  ],
  ASSIGNED: [
    {
      to: ComplaintStatus.PROOF_UPLOADED,
      roles: [UserRole.FIELD_VALIDATOR, UserRole.OFFICIAL, UserRole.ADMIN],
    },
  ],
  PROOF_UPLOADED: [
    {
      to: ComplaintStatus.RESOLVED,
      roles: [UserRole.OFFICIAL, UserRole.GOVT_PLANNER, UserRole.ADMIN],
    },
  ],
  RESOLVED: [
    {
      to: ComplaintStatus.REOPENED,
      roles: [UserRole.CITIZEN, UserRole.OFFICIAL, UserRole.ADMIN],
    },
  ],
  REOPENED: [
    {
      to: ComplaintStatus.VERIFIED,
      roles: [UserRole.OFFICIAL, UserRole.GOVT_PLANNER, UserRole.ADMIN],
    },
    {
      to: ComplaintStatus.ASSIGNED,
      roles: [UserRole.OFFICIAL, UserRole.GOVT_PLANNER, UserRole.ADMIN],
    },
  ],
};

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
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin mutation rejected");
  }
  const user = await getCurrentUser(req);
  if (!user) return apiError(401, "UNAUTHORIZED", "Authentication required");

  const complaint = await prisma.complaint.findUnique({ where: { id: context.params.id } });
  if (!complaint) return apiError(404, "NOT_FOUND", "Complaint not found");

  let toStatus: string;
  let note: string;
  let assignedValidatorId: string | undefined;
  let lat: number | undefined;
  let lng: number | undefined;
  let uploadedPhotoPath: string | null = null;

  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const fd = await req.formData();
    toStatus = String(fd.get("toStatus") ?? "");
    note = String(fd.get("note") ?? "");
    assignedValidatorId = fd.get("assignedValidatorId")
      ? String(fd.get("assignedValidatorId"))
      : undefined;
    lat = fd.get("lat") ? Number(fd.get("lat")) : undefined;
    lng = fd.get("lng") ? Number(fd.get("lng")) : undefined;

    const photo = fd.get("photo");
    if (photo instanceof File && photo.size > 0 && photo.size <= 10 * 1024 * 1024) {
      const buf = Buffer.from(await photo.arrayBuffer());
      const ext = detectImageExtension(buf);
      if (!ext) {
        return apiError(415, "UNSUPPORTED_MEDIA_TYPE", "Proof photo must be JPEG/PNG/WebP");
      }
      const fname = `cmp-ev-${crypto.randomUUID()}.${ext}`;
      const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? "./public/uploads");
      await fs.mkdir(uploadRoot, { recursive: true });
      await fs.writeFile(path.join(uploadRoot, fname), buf);
      uploadedPhotoPath = `/uploads/${fname}`;
    }
  } else {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
    }
    const b = (body ?? {}) as Record<string, unknown>;
    toStatus = String(b.toStatus ?? "");
    note = String(b.note ?? "");
    assignedValidatorId = b.assignedValidatorId ? String(b.assignedValidatorId) : undefined;
    lat = typeof b.lat === "number" ? b.lat : undefined;
    lng = typeof b.lng === "number" ? b.lng : undefined;
  }

  const parsed = complaintTransitionSchema.safeParse({
    toStatus,
    note,
    assignedValidatorId,
    lat,
    lng,
  });
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid transition payload", parsed.error.flatten());
  }

  const rule = ALLOWED_TRANSITIONS[complaint.status].find((r) => r.to === parsed.data.toStatus);
  if (!rule) {
    return apiError(
      409,
      "INVALID_STATE_TRANSITION",
      `Cannot transition complaint from ${complaint.status} to ${parsed.data.toStatus}`
    );
  }
  if (!rule.roles.includes(user.role)) {
    return apiError(
      403,
      "FORBIDDEN",
      `Role ${user.role} cannot transition complaint to ${parsed.data.toStatus}`
    );
  }
  if (
    parsed.data.toStatus === ComplaintStatus.ASSIGNED &&
    !parsed.data.assignedValidatorId
  ) {
    return apiError(400, "VALIDATOR_REQUIRED", "Select a Field Validator to assign this complaint");
  }

  const updated = await prisma.complaint.update({
    where: { id: complaint.id },
    data: {
      status: parsed.data.toStatus,
      ...(parsed.data.assignedValidatorId
        ? { assignedValidatorId: parsed.data.assignedValidatorId }
        : {}),
      ...(parsed.data.toStatus === ComplaintStatus.VERIFIED
        ? { officialNote: parsed.data.note }
        : {}),
      ...(parsed.data.toStatus === ComplaintStatus.RESOLVED
        ? { resolutionNote: parsed.data.note }
        : {}),
      ...(parsed.data.toStatus === ComplaintStatus.REOPENED
        ? { reopenReason: parsed.data.note }
        : {}),
      events: {
        create: {
          actorId: user.id,
          actorRole: user.role,
          fromStatus: complaint.status,
          toStatus: parsed.data.toStatus,
          note: parsed.data.note,
          photoPath: uploadedPhotoPath,
          lat: parsed.data.lat ?? null,
          lng: parsed.data.lng ?? null,
        },
      },
    },
    include: {
      events: {
        orderBy: { createdAt: "asc" },
        include: { actor: { select: { name: true, role: true } } },
      },
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: `COMPLAINT_${parsed.data.toStatus}`,
    entityType: "Complaint",
    entityId: complaint.id,
    meta: { from: complaint.status, to: parsed.data.toStatus },
    ip: extractClientIp(req),
  });

  return NextResponse.json({ complaint: updated });
}
