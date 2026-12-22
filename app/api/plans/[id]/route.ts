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

  const plan = await prisma.restorationPlan.findUnique({
    where: { id: context.params.id },
    include: {
      district: true,
      items: {
        orderBy: { rank: "asc" },
        include: {
          waterBody: {
            select: {
              id: true,
              name: true,
              type: true,
              lat: true,
              lng: true,
              areaM2: true,
              status: true,
            },
          },
        },
      },
    },
  });

  if (!plan) {
    return apiError(404, "PLAN_NOT_FOUND", "Restoration plan not found");
  }

  return NextResponse.json({ plan });
}
