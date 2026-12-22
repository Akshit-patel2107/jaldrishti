import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Authentication required");
  }
  return NextResponse.json({
    user,
    authenticated: true,
  });
}
