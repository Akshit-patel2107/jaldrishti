import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookies, verifyCsrfOrigin } from "@/lib/auth";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin logout rejected");
  }
  const res = NextResponse.json({ ok: true });
  return clearSessionCookies(res, req);
}
