import { NextRequest, NextResponse } from "next/server";

const ALLOWED_LOCAL_ORIGINS = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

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

export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    return applyCorsHeaders(new NextResponse(null, { status: 204 }), origin);
  }
  const res = NextResponse.next();
  return applyCorsHeaders(res, origin);
}

export const config = {
  matcher: ["/api/:path*"],
};
