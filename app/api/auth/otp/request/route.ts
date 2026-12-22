import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { verifyCsrfOrigin } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/rbac";
import { otpRequestSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin OTP request rejected");
  }
  if (!isDatabaseConfigured()) {
    return apiError(503, "DB_UNAVAILABLE", "Database is not connected.");
  }

  const ip = extractClientIp(req);
  const rl = checkRateLimit(`otp-req:${ip}`, 20, 15 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(429, "RATE_LIMITED", "Too many OTP requests.");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = otpRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid phone number", parsed.error.flatten());
  }

  const phone = parsed.data.phone;
  const isDemo = process.env.ENABLE_DEMO_OTP !== "false";
  const otpPlain = isDemo ? "123456" : String(crypto.randomInt(100000, 999999));
  const codeHash = await bcrypt.hash(otpPlain, 10);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await prisma.otpCode.create({
    data: {
      phone,
      codeHash,
      expiresAt,
      isDemo,
    },
  });

  // Ensure existing user or allow CITIZEN self-registration upon verify
  const existingUser = await prisma.user.findUnique({ where: { phone } });

  await recordAuditLog({
    userId: existingUser?.id ?? null,
    action: "OTP_REQUESTED",
    entityType: "OtpCode",
    entityId: phone,
    meta: { isDemo, role: existingUser?.role ?? UserRole.CITIZEN },
    ip,
  });

  return NextResponse.json({
    sent: true,
    isDemo,
    ...(isDemo ? { demoOtp: otpPlain } : {}),
    expiresAt: expiresAt.toISOString(),
    rolePreview: existingUser?.role ?? UserRole.CITIZEN,
  });
}
