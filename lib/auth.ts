import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import { decode, encode, getToken } from "next-auth/jwt";
import CredentialsProvider from "next-auth/providers/credentials";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "./db";
import { apiError, hasAnyRole, type SessionUser } from "./rbac";
import { loginSchema } from "./zod-schemas";

declare module "next-auth" {
  interface Session {
    user: SessionUser;
  }
  interface User {
    id: string;
    email: string;
    name: string;
    role: UserRole;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    sessionId?: string;
  }
}

export const SESSION_COOKIE_PLAIN = "next-auth.session-token";
export const SESSION_COOKIE_SECURE = "__Secure-next-auth.session-token";
export const REFRESH_COOKIE_PLAIN = "jaldrishti.refresh-token";
export const REFRESH_COOKIE_SECURE = "__Secure-jaldrishti.refresh-token";

const ACCESS_TTL_SECONDS = 60 * 60; // 1 hour short-lived JWT access token
const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 day DB-backed refresh session

export function resolveSessionCookieConfig(req?: NextRequest): {
  cookieName: string;
  refreshCookieName: string;
  secure: boolean;
} {
  const nextAuthUrl = process.env.NEXTAUTH_URL ?? "";
  const forwardedProto = req?.headers.get("x-forwarded-proto") ?? "";
  const isHttps = nextAuthUrl.startsWith("https://") || forwardedProto === "https";
  return {
    cookieName: isHttps ? SESSION_COOKIE_SECURE : SESSION_COOKIE_PLAIN,
    refreshCookieName: isHttps ? REFRESH_COOKIE_SECURE : REFRESH_COOKIE_PLAIN,
    secure: isHttps,
  };
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function setSessionCookie(
  res: NextResponse,
  token: string,
  req?: NextRequest,
  refreshToken?: string
): NextResponse {
  const { cookieName, refreshCookieName, secure } = resolveSessionCookieConfig(req);
  res.cookies.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: REFRESH_TTL_SECONDS,
  });
  if (refreshToken) {
    res.cookies.set(refreshCookieName, refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: REFRESH_TTL_SECONDS,
    });
  }
  return res;
}

export function clearSessionCookies(res: NextResponse, req?: NextRequest): NextResponse {
  const { secure } = resolveSessionCookieConfig(req);
  for (const name of [
    SESSION_COOKIE_PLAIN,
    SESSION_COOKIE_SECURE,
    REFRESH_COOKIE_PLAIN,
    REFRESH_COOKIE_SECURE,
  ]) {
    res.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: name.startsWith("__Secure-") ? true : secure,
      path: "/",
      maxAge: 0,
    });
  }
  return res;
}

export async function issueDbSessionAndCookies(params: {
  user: { id: string; email: string; name: string; role: UserRole };
  req: NextRequest;
  res: NextResponse;
  userAgent?: string | null;
  ipAddress?: string | null;
}): Promise<{ accessToken: string; sessionId: string }> {
  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET / NEXTAUTH_SECRET is not configured");
  }

  const rawRefresh = crypto.randomBytes(48).toString("hex");
  const refreshHash = hashRefreshToken(rawRefresh);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

  const dbSession = await prisma.authSession.create({
    data: {
      userId: params.user.id,
      refreshTokenHash: refreshHash,
      userAgent: params.userAgent ?? params.req.headers.get("user-agent") ?? null,
      ipAddress: params.ipAddress ?? null,
      expiresAt,
    },
  });

  await prisma.user.update({
    where: { id: params.user.id },
    data: { lastLoginAt: new Date() },
  });

  const accessToken = await encode({
    token: {
      id: params.user.id,
      email: params.user.email,
      name: params.user.name,
      role: params.user.role,
      sessionId: dbSession.id,
      sub: params.user.id,
    },
    secret,
    maxAge: ACCESS_TTL_SECONDS,
  });

  setSessionCookie(params.res, accessToken, params.req, rawRefresh);
  return { accessToken, sessionId: dbSession.id };
}

export async function revokeSessionForRequest(req: NextRequest): Promise<void> {
  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  const rawRefresh =
    req.cookies.get(REFRESH_COOKIE_SECURE)?.value ??
    req.cookies.get(REFRESH_COOKIE_PLAIN)?.value;

  if (rawRefresh) {
    await prisma.authSession.updateMany({
      where: { refreshTokenHash: hashRefreshToken(rawRefresh), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  if (secret) {
    for (const cookieName of [SESSION_COOKIE_PLAIN, SESSION_COOKIE_SECURE]) {
      try {
        const tok = await getToken({ req, secret, cookieName });
        if (tok?.sessionId) {
          await prisma.authSession.updateMany({
            where: { id: tok.sessionId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      } catch {
        // ignore invalid cookies during logout
      }
    }
  }
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: ACCESS_TTL_SECONDS,
  },
  pages: {
    signIn: "/login",
  },
  secret: process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET,
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
        });
        if (!user || !user.isActive) return null;

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.name = user.name;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      session.user = {
        id: token.id,
        email: token.email,
        name: token.name,
        role: token.role,
      };
      return session;
    },
  },
};

export function verifyCsrfOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin) {
    const secFetchSite = req.headers.get("sec-fetch-site");
    return !secFetchSite || secFetchSite === "same-origin" || secFetchSite === "none";
  }
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.host === host) return true;
    const isLocalOrigin =
      parsedOrigin.hostname === "localhost" || parsedOrigin.hostname === "127.0.0.1";
    const hostName = host.split(":")[0];
    const isLocalHost = hostName === "localhost" || hostName === "127.0.0.1";
    return isLocalOrigin && isLocalHost;
  } catch {
    return false;
  }
}

async function verifyActiveUserAndSession(decoded: {
  id?: string;
  sessionId?: string;
}): Promise<SessionUser | null> {
  if (!decoded.id) return null;
  if (decoded.sessionId) {
    const sess = await prisma.authSession.findUnique({
      where: { id: decoded.sessionId },
      include: {
        user: {
          select: { id: true, email: true, name: true, role: true, isActive: true, phone: true },
        },
      },
    });
    if (!sess || sess.revokedAt || sess.expiresAt <= new Date() || !sess.user.isActive) {
      return null;
    }
    return {
      id: sess.user.id,
      email: sess.user.email,
      name: sess.user.name,
      role: sess.user.role,
      phone: sess.user.phone,
    };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: decoded.id },
    select: { id: true, email: true, name: true, role: true, isActive: true, phone: true },
  });
  if (!dbUser || !dbUser.isActive) return null;
  return {
    id: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    role: dbUser.role,
    phone: dbUser.phone,
  };
}

export async function getCurrentUser(req?: NextRequest): Promise<SessionUser | null> {
  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;

  if (req && secret) {
    try {
      const bearer = req.headers.get("authorization");
      if (bearer && bearer.startsWith("Bearer ")) {
        const rawJwt = bearer.slice("Bearer ".length).trim();
        const decoded = await decode({ token: rawJwt, secret });
        if (decoded?.id) {
          const verified = await verifyActiveUserAndSession(decoded);
          if (verified) return verified;
          return null;
        }
      }

      for (const cookieName of [SESSION_COOKIE_PLAIN, SESSION_COOKIE_SECURE]) {
        const token = await getToken({ req, secret, cookieName });
        if (token?.id) {
          const verified = await verifyActiveUserAndSession(token);
          if (verified) return verified;
          return null;
        }
      }
    } catch {
      return null;
    }
  }

  try {
    const session = await getServerSession(authOptions);
    if (session?.user?.id) {
      return await verifyActiveUserAndSession({ id: session.user.id });
    }
  } catch {
    // No server session context
  }

  return null;
}

export async function requireRole(
  req: NextRequest,
  allowedRoles: readonly UserRole[]
): Promise<{ user: SessionUser; error?: never } | { user?: never; error: NextResponse }> {
  if (!verifyCsrfOrigin(req)) {
    return { error: apiError(403, "CSRF_REJECTED", "Cross-origin mutation rejected") };
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return { error: apiError(401, "UNAUTHORIZED", "Authentication required") };
  }
  if (!hasAnyRole(user.role, allowedRoles)) {
    return {
      error: apiError(
        403,
        "FORBIDDEN",
        `Role ${user.role} is not permitted for this operation`
      ),
    };
  }
  return { user };
}
