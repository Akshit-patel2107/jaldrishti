import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ROLE_CAPABILITIES } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.ANY_AUTHENTICATED);
  if (auth.error) return auth.error;

  const plans = await prisma.restorationPlan.findMany({
    take: 30,
    orderBy: { createdAt: "desc" },
    include: {
      district: { select: { id: true, name: true, state: true } },
      _count: { select: { items: true } },
    },
  });

  return NextResponse.json({ plans });
}
