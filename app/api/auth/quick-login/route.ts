import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";

export async function POST() {
  return apiError(
    410,
    "QUICK_LOGIN_DISABLED",
    "Local demo quick-login bypasses are disabled. Sign in with verified operator or citizen credentials."
  );
}
