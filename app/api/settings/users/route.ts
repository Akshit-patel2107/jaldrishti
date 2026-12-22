import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { adminUpdateUserSchema, createUserSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user || user.role !== UserRole.ADMIN || !isDatabaseConfigured()) {
    return NextResponse.json({ users: [], isAdmin: user?.role === UserRole.ADMIN });
  }

  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ users, isAdmin: true });
  } catch (err) {
    console.error("[/api/settings/users] GET failed:", err);
    return NextResponse.json({ users: [], isAdmin: true });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.ADMIN_ONLY);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid user payload", parsed.error.flatten());
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return apiError(409, "EMAIL_EXISTS", "A user with this email already exists");
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const created = await prisma.user.create({
    data: {
      email,
      name: parsed.data.name,
      passwordHash,
      role: parsed.data.role,
      createdByAdminId: auth.user.id,
      isActive: true,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  await recordAuditLog({
    userId: auth.user.id,
    action: "USER_CREATED",
    entityType: "User",
    entityId: created.id,
    meta: { email: created.email, role: created.role },
    ip: extractClientIp(req),
  });

  return NextResponse.json({ user: created }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.ADMIN_ONLY);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = adminUpdateUserSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid user update payload", parsed.error.flatten());
  }

  const updateData: {
    isActive?: boolean;
    role?: UserRole;
    passwordHash?: string;
  } = {};

  if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;
  if (parsed.data.role !== undefined) updateData.role = parsed.data.role;
  if (parsed.data.newPassword) {
    updateData.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  }

  const updated = await prisma.user.update({
    where: { id: parsed.data.userId },
    data: updateData,
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
    },
  });

  if (parsed.data.isActive === false || parsed.data.newPassword) {
    await prisma.authSession.updateMany({
      where: { userId: updated.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  await recordAuditLog({
    userId: auth.user.id,
    action: "USER_UPDATED",
    entityType: "User",
    entityId: updated.id,
    meta: { isActive: updated.isActive, role: updated.role, passwordReset: Boolean(parsed.data.newPassword) },
    ip: extractClientIp(req),
  });

  return NextResponse.json({ user: updated });
}
