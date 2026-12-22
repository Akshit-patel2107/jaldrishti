import crypto from "node:crypto";
import { encode } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";
import {
  clearSessionCookies,
  hashRefreshToken,
  REFRESH_COOKIE_PLAIN,
  REFRESH_COOKIE_SECURE,
  setSessionCookie,
  verifyCsrfOrigin,
} from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin refresh rejected");
  }
  if (!isDatabaseConfigured()) {
    return apiError(503, "DB_UNAVAILABLE", "Database is not connected");
  }

  const rawRefresh =
    req.cookies.get(REFRESH_COOKIE_SECURE)?.value ??
    req.cookies.get(REFRESH_COOKIE_PLAIN)?.value;

  if (!rawRefresh) {
    return apiError(401, "NO_REFRESH_TOKEN", "Session refresh token missing");
  }

  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!secret) {
    return apiError(500, "CONFIG_ERROR", "Session secret not configured");
  }

  try {
    const existing = await prisma.authSession.findUnique({
      where: { refreshTokenHash: hashRefreshToken(rawRefresh) },
      include: {
        user: {
          select: { id: true, email: true, name: true, role: true, isActive: true },
        },
      },
    });

    if (
      !existing ||
      existing.revokedAt ||
      existing.expiresAt <= new Date() ||
      !existing.user.isActive
    ) {
      const res = apiError(401, "INVALID_SESSION", "Session expired or revoked");
      return clearSessionCookies(res, req);
    }

    const nextRefreshRaw = crypto.randomBytes(48).toString("hex");
    const nextExpiresAt = new Date(Date.now() + 60 * 60 * 24 * 7 * 1000);

    await prisma.authSession.update({
      where: { id: existing.id },
      data: {
        refreshTokenHash: hashRefreshToken(nextRefreshRaw),
        expiresAt: nextExpiresAt,
      },
    });

    const accessToken = await encode({
      token: {
        id: existing.user.id,
        email: existing.user.email,
        name: existing.user.name,
        role: existing.user.role,
        sessionId: existing.id,
        sub: existing.user.id,
      },
      secret,
      maxAge: 60 * 60,
    });

    const res = NextResponse.json({
      user: {
        id: existing.user.id,
        email: existing.user.email,
        name: existing.user.name,
        role: existing.user.role,
      },
      token: accessToken,
      authenticated: true,
    });

    return setSessionCookie(res, accessToken, req, nextRefreshRaw);
  } catch (err) {
    console.error("[/api/auth/refresh] Failed:", err);
    return apiError(500, "REFRESH_FAILED", "Unable to rotate session token");
  }
}
