import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { encode } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { verifyCsrfOrigin } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { apiError } from "@/lib/rbac";
import { otpVerifySchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin OTP verify rejected");
  }
  if (!isDatabaseConfigured()) {
    return apiError(503, "DB_UNAVAILABLE", "Database is not connected.");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = otpVerifySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid OTP payload", parsed.error.flatten());
  }

  const { phone, code, name } = parsed.data;
  const otpRow = await prisma.otpCode.findFirst({
    where: { phone, usedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!otpRow || otpRow.expiresAt.getTime() < Date.now()) {
    return apiError(401, "OTP_EXPIRED", "OTP code expired or not found. Request a new code.");
  }
  if (otpRow.attempts >= 5) {
    return apiError(429, "OTP_LOCKED", "Maximum OTP verification attempts exceeded.");
  }

  const valid = await bcrypt.compare(code, otpRow.codeHash);
  if (!valid) {
    await prisma.otpCode.update({
      where: { id: otpRow.id },
      data: { attempts: { increment: 1 } },
    });
    return apiError(401, "OTP_INVALID", "Incorrect OTP code.");
  }

  await prisma.otpCode.update({
    where: { id: otpRow.id },
    data: { usedAt: new Date() },
  });

  let user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    const randomPass = crypto.randomBytes(24).toString("hex");
    user = await prisma.user.create({
      data: {
        phone,
        email: `citizen-${phone.replace(/\D/g, "")}@citizen.jaldrishti.in`,
        name: name ?? `Citizen ${phone.slice(-4)}`,
        passwordHash: await bcrypt.hash(randomPass, 12),
        role: UserRole.CITIZEN,
      },
    });
  }

  if (!user.isActive) {
    return apiError(403, "ACCOUNT_DISABLED", "Account disabled by administrator.");
  }

  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!secret) {
    return apiError(500, "CONFIG_ERROR", "Session secret not configured");
  }

  const token = await encode({
    token: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      sub: user.id,
    },
    secret,
    maxAge: 60 * 60 * 24 * 7,
  });

  await recordAuditLog({
    userId: user.id,
    action: "AUTH_OTP_LOGIN",
    entityType: "User",
    entityId: user.id,
    meta: { phone, role: user.role, isDemo: otpRow.isDemo },
    ip: extractClientIp(req),
  });

  const isProd = process.env.NODE_ENV === "production";
  const cookieName = isProd ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const res = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      role: user.role,
    },
  });
  res.cookies.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
