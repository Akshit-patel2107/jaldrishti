import { NextRequest, NextResponse } from "next/server";
import { verifyCsrfOrigin } from "@/lib/auth";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin logout rejected");
  }
  const res = NextResponse.json({ ok: true });
  for (const name of ["next-auth.session-token", "__Secure-next-auth.session-token"]) {
    res.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
  }
  return res;
}
