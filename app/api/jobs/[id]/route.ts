import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.ANY_AUTHENTICATED);
  if (auth.error) return auth.error;

  const job = await prisma.detectionJob.findUnique({
    where: { id: context.params.id },
  });

  if (!job) {
    return apiError(404, "JOB_NOT_FOUND", "Detection job not found");
  }

  return NextResponse.json({ job });
}
