import bcrypt from "bcryptjs";
import { encode } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";
import { recordAuditLog, extractClientIp } from "@/lib/audit";
import { setSessionCookie, verifyCsrfOrigin } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/rbac";
import { loginSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin login rejected");
  }

  const ip = extractClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 30, 15 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(429, "RATE_LIMITED", "Too many login attempts. Try again later.");
  }

  if (!isDatabaseConfigured()) {
    return apiError(
      503,
      "DB_UNAVAILABLE",
      "Database is not configured. Check DATABASE_URL in .env."
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid credentials payload", parsed.error.flatten());
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase() },
    });
    if (!user) {
      return apiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }
    if (!user.isActive) {
      return apiError(403, "ACCOUNT_DISABLED", "Account disabled by administrator");
    }

    const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      return apiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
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
      action: "AUTH_LOGIN",
      entityType: "User",
      entityId: user.id,
      meta: { email: user.email, role: user.role },
      ip,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      token,
    });
    return setSessionCookie(res, token, req);
  } catch (err) {
    console.error("[/api/auth/login] Unexpected error:", err);
    return apiError(
      500,
      "LOGIN_INTERNAL_ERROR",
      err instanceof Error ? err.message : "Database authentication query failed"
    );
  }
}
