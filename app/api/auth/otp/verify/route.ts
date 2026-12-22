import { NextRequest } from "next/server";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";

export async function POST(_req: NextRequest) {
  return apiError(
    410,
    "DEMO_OTP_DISABLED",
    "Demo OTP verification is disabled. Sign in or register at /login using database-backed credentials."
  );
}
