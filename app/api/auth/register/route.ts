import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { issueDbSessionAndCookies, verifyCsrfOrigin } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/rbac";
import { registerSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin registration rejected");
  }

  const ip = extractClientIp(req);
  const rl = checkRateLimit(`register:${ip}`, 20, 15 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(429, "RATE_LIMITED", "Too many registration attempts. Try again later.");
  }

  if (!isDatabaseConfigured()) {
    return apiError(503, "DB_UNAVAILABLE", "Database is not configured.");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid registration input",
      parsed.error.flatten()
    );
  }

  const email = parsed.data.email.toLowerCase();

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return apiError(409, "EMAIL_EXISTS", "An account with this email already exists");
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const created = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email,
        passwordHash,
        role: UserRole.CITIZEN,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
    });

    const res = NextResponse.json(
      { user: created, authenticated: true },
      { status: 201 }
    );

    const { accessToken } = await issueDbSessionAndCookies({
      user: created,
      req,
      res,
      ipAddress: ip,
    });

    await recordAuditLog({
      userId: created.id,
      action: "AUTH_REGISTER",
      entityType: "User",
      entityId: created.id,
      meta: { email: created.email, role: created.role },
      ip,
    });

    return NextResponse.json(
      { user: created, token: accessToken, authenticated: true },
      { status: 201, headers: res.headers }
    );
  } catch (err) {
    console.error("[/api/auth/register] Failed:", err);
    return apiError(500, "REGISTER_INTERNAL_ERROR", "Unable to register user account");
  }
}
