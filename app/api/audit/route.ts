import { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== UserRole.ADMIN || !isDatabaseConfigured()) {
    return NextResponse.json({ logs: [], isAdmin: user?.role === UserRole.ADMIN });
  }

  const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? "50");
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 50;

  try {
    const logs = await prisma.auditLog.findMany({
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, email: true, name: true, role: true } },
      },
    });
    return NextResponse.json({ logs, isAdmin: true });
  } catch (err) {
    console.error("[/api/audit] GET failed:", err);
    return NextResponse.json({ logs: [], isAdmin: true });
  }
}
