import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED_LOCAL_ORIGINS = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

const PROTECTED_PREFIXES = [
  "/detection",
  "/detect",
  "/map",
  "/pipeline",
  "/validate",
  "/settings",
  "/citizen",
  "/complaints",
  "/cascade",
  "/lost",
  "/lifecycle",
  "/impact",
  "/digital-twin",
  "/portal",
  "/csr",
  "/assistant",
  "/waterbody",
  "/monitor",
] as const;

function applyCorsHeaders(res: NextResponse, origin: string | null) {
  if (origin && (ALLOWED_LOCAL_ORIGINS.has(origin) || origin === process.env.NEXTAUTH_URL)) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Vary", "Origin");
  }
  res.headers.set("Access-Control-Allow-Credentials", "true");
  res.headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const origin = req.headers.get("origin");

  if (pathname.startsWith("/api/")) {
    if (req.method === "OPTIONS") {
      return applyCorsHeaders(new NextResponse(null, { status: 204 }), origin);
    }
    const res = NextResponse.next();
    return applyCorsHeaders(res, origin);
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  let hasSession = false;

  if (secret) {
    for (const cookieName of ["next-auth.session-token", "__Secure-next-auth.session-token"]) {
      const tok = await getToken({ req, secret, cookieName });
      if (tok?.id) {
        hasSession = true;
        break;
      }
    }
  }

  if (!hasSession) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/:path*",
    "/detection/:path*",
    "/detect/:path*",
    "/map/:path*",
    "/pipeline/:path*",
    "/validate/:path*",
    "/settings/:path*",
    "/citizen/:path*",
    "/complaints/:path*",
    "/cascade/:path*",
    "/lost/:path*",
    "/lifecycle/:path*",
    "/impact/:path*",
    "/digital-twin/:path*",
    "/portal/:path*",
    "/csr/:path*",
    "/assistant/:path*",
    "/waterbody/:path*",
    "/monitor/:path*",
  ],
};
