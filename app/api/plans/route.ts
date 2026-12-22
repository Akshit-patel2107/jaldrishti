import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ plans: [], dbConnected: false });
  }
  try {
    const plans = await prisma.restorationPlan.findMany({
      take: 30,
      orderBy: { createdAt: "desc" },
      include: {
        district: { select: { id: true, name: true, state: true } },
        _count: { select: { items: true } },
      },
    });
    return NextResponse.json({ plans, dbConnected: true });
  } catch (err) {
    console.error("[/api/plans] GET failed:", err);
    return NextResponse.json({ plans: [], dbConnected: false });
  }
}
