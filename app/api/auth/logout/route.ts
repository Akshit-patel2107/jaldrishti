import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookies, revokeSessionForRequest, verifyCsrfOrigin } from "@/lib/auth";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return apiError(403, "CSRF_REJECTED", "Cross-origin logout rejected");
  }
  try {
    await revokeSessionForRequest(req);
  } catch (err) {
    console.error("[/api/auth/logout] Revoke session warning:", err);
  }
  const res = NextResponse.json({ ok: true });
  return clearSessionCookies(res, req);
}
