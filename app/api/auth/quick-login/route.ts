import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { encode } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { setSessionCookie, verifyCsrfOrigin } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";

const quickLoginSchema = z.object({
  role: z.nativeEnum(UserRole),
});

const ROLE_PROFILE: Record<UserRole, { email: string; name: string }> = {
  ADMIN: { email: "admin@jaldrishti.in", name: "JALDRISHTI Admin Operator" },
  GOVT_PLANNER: { email: "planner@jaldrishti.in", name: "District Water Planner" },
  OFFICIAL: { email: "official@jaldrishti.in", name: "District Water Official" },
  CSR_FUNDER: { email: "csr@jaldrishti.in", name: "CSR Hydro Impact Fund" },
  FIELD_VALIDATOR: { email: "validator@jaldrishti.in", name: "Gram Panchayat Validator" },
  CITIZEN: { email: "citizen@jaldrishti.in", name: "Citizen Water Reporter" },
  VIEWER: { email: "viewer@jaldrishti.in", name: "Read-Only Analyst" },
};

function isLocalDevelopmentHost(req: NextRequest): boolean {
  if (process.env.ALLOW_LOCAL_QUICK_LOGIN === "true") return true;
  if (process.env.NODE_ENV !== "production") return true;
  const host = (req.headers.get("host") ?? "").split(":")[0]?.toLowerCase() ?? "";
  return host === "localhost" || host === "127.0.0.1";
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin quick login rejected");
  }
  if (!isLocalDevelopmentHost(req)) {
    return apiError(403, "QUICK_LOGIN_DISABLED", "Local quick access is only enabled on localhost");
  }
  if (!isDatabaseConfigured()) {
    return apiError(503, "DB_UNAVAILABLE", "Database is not connected");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = quickLoginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid RBAC role", parsed.error.flatten());
  }

  try {
    const role = parsed.data.role;
    let user = await prisma.user.findFirst({
      where: { role, isActive: true },
      orderBy: { createdAt: "asc" },
    });

    if (!user) {
      const profile = ROLE_PROFILE[role];
      const randomPass = process.env.SEED_ADMIN_PASSWORD ?? crypto.randomBytes(16).toString("hex");
      const hash = await bcrypt.hash(randomPass, 10);
      user = await prisma.user.upsert({
        where: { email: profile.email },
        update: { role, isActive: true },
        create: {
          email: profile.email,
          name: profile.name,
          role,
          passwordHash: hash,
        },
      });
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
      action: "AUTH_QUICK_LOGIN",
      entityType: "User",
      entityId: user.id,
      meta: { email: user.email, role: user.role, localDev: true },
      ip: extractClientIp(req),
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
    console.error("[/api/auth/quick-login] Failed:", err);
    return apiError(
      500,
      "QUICK_LOGIN_FAILED",
      err instanceof Error ? err.message : "Failed to create local operator session"
    );
  }
}
