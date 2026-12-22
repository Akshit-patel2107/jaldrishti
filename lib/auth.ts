import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import { decode, getToken } from "next-auth/jwt";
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
  }
}

const SESSION_COOKIE_PLAIN = "next-auth.session-token";
const SESSION_COOKIE_SECURE = "__Secure-next-auth.session-token";

export function resolveSessionCookieConfig(req?: NextRequest): {
  cookieName: string;
  secure: boolean;
} {
  const nextAuthUrl = process.env.NEXTAUTH_URL ?? "";
  const forwardedProto = req?.headers.get("x-forwarded-proto") ?? "";
  const isHttps = nextAuthUrl.startsWith("https://") || forwardedProto === "https";
  return {
    cookieName: isHttps ? SESSION_COOKIE_SECURE : SESSION_COOKIE_PLAIN,
    secure: isHttps,
  };
}

export function setSessionCookie(
  res: NextResponse,
  token: string,
  req?: NextRequest
): NextResponse {
  const { cookieName, secure } = resolveSessionCookieConfig(req);
  res.cookies.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}

export function clearSessionCookies(res: NextResponse, req?: NextRequest): NextResponse {
  const { secure } = resolveSessionCookieConfig(req);
  for (const name of [SESSION_COOKIE_PLAIN, SESSION_COOKIE_SECURE]) {
    res.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: name === SESSION_COOKIE_SECURE ? true : secure,
      path: "/",
      maxAge: 0,
    });
  }
  return res;
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7,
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

export async function getCurrentUser(req?: NextRequest): Promise<SessionUser | null> {
  try {
    const session = await getServerSession(authOptions);
    if (session?.user?.id) return session.user;
  } catch {
    // Fall through to request token decoding
  }

  if (!req) return null;
  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!secret) return null;

  try {
    const bearer = req.headers.get("authorization");
    if (bearer && bearer.startsWith("Bearer ")) {
      const rawJwt = bearer.slice("Bearer ".length).trim();
      const decoded = await decode({ token: rawJwt, secret });
      if (decoded?.id && decoded?.role) {
        return {
          id: decoded.id,
          email: decoded.email,
          name: decoded.name,
          role: decoded.role,
        };
      }
    }

    for (const cookieName of [SESSION_COOKIE_PLAIN, SESSION_COOKIE_SECURE]) {
      const token = await getToken({ req, secret, cookieName });
      if (token?.id && token?.role) {
        return {
          id: token.id,
          email: token.email,
          name: token.name,
          role: token.role,
        };
      }
    }
  } catch {
    return null;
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
