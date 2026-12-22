import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        db: "disconnected",
        error: {
          code: "DB_NOT_CONFIGURED",
          message: "Set DATABASE_URL in .env to connect PostgreSQL + PostGIS.",
        },
      },
      { status: 503 }
    );
  }

  try {
    const dbCheck = await prisma.$queryRaw<Array<{ postgis_version: string }>>`
      SELECT PostGIS_Version() AS postgis_version
    `;
    const [unitRates, assumptions] = await Promise.all([
      prisma.unitRate.count({ where: { isActive: true } }),
      prisma.planningAssumption.count(),
    ]);
    return NextResponse.json({
      ok: true,
      db: "connected",
      status: "ok",
      database: "connected",
      postgis: dbCheck[0]?.postgis_version ?? "unknown",
      activeUnitRates: unitRates,
      planningAssumptions: assumptions,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[/api/health] DB health check failed:", err);
    const message = err instanceof Error ? err.message : "Database health check failed";
    return NextResponse.json(
      {
        ok: false,
        db: "disconnected",
        error: {
          code: "DB_UNAVAILABLE",
          message,
        },
      },
      { status: 503 }
    );
  }
}
