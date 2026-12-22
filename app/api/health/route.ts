import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function classifyDbError(err: unknown): { code: string; message: string } {
  const rawMsg = err instanceof Error ? err.message : "Database health check failed";
  const errCode = (err as { code?: string })?.code ?? "";

  if (errCode === "ECONNREFUSED" || rawMsg.includes("ECONNREFUSED")) {
    return { code: "ECONNREFUSED", message: "PostgreSQL refused connection on configured host/port." };
  }
  if (errCode === "ETIMEDOUT" || rawMsg.includes("ETIMEDOUT") || rawMsg.toLowerCase().includes("timeout")) {
    return { code: "ETIMEDOUT", message: "Database connection timed out." };
  }
  if (errCode === "ENOTFOUND" || rawMsg.includes("ENOTFOUND")) {
    return { code: "ENOTFOUND", message: "Database host could not be resolved via DNS." };
  }
  if (rawMsg.toLowerCase().includes("password authentication failed")) {
    return { code: "AUTH_FAILED", message: "Database credentials rejected by PostgreSQL." };
  }
  return { code: "DB_UNAVAILABLE", message: rawMsg };
}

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
    const classified = classifyDbError(err);
    return NextResponse.json(
      {
        ok: false,
        db: "disconnected",
        error: classified,
      },
      { status: 503 }
    );
  }
}
