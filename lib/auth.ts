import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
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
        if (!user) return null;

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
    // Allow non-browser API clients only when sec-fetch-site is absent and no origin header is set
    const secFetchSite = req.headers.get("sec-fetch-site");
    return !secFetchSite || secFetchSite === "same-origin" || secFetchSite === "none";
  }
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return session.user;
}

export async function requireRole(
  req: NextRequest,
  allowedRoles: readonly UserRole[]
): Promise<{ user: SessionUser; error?: never } | { user?: never; error: NextResponse }> {
  if (!verifyCsrfOrigin(req)) {
    return { error: apiError(403, "CSRF_REJECTED", "Cross-origin mutation rejected") };
  }
  const user = await getCurrentUser();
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
