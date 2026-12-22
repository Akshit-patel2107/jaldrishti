import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      dbConnected: false,
      summary: {
        totalSites: 0,
        restoredOrMonitoring: 0,
        totalRechargeNormalM3Yr: 0,
        totalCostInr: 0,
        avgCostPerM3Inr: null,
        estimatedPopulationServed: 0,
        estimatedAgriHaSupported: 0,
      },
      scenarios: [],
      projects: [],
      certificates: [],
    });
  }

  try {
    const [totalSites, restoredOrMonitoring, scores, projects, certificates] = await Promise.all([
      prisma.waterBody.count(),
      prisma.waterBody.count({ where: { status: { in: ["RESTORED", "MONITORING", "RESTORING"] } } }),
      prisma.$queryRaw<
        Array<{
          waterBodyId: string;
          rechargeM3Yr: number;
          costInr: number;
          communityScore: number;
          areaM2: number;
        }>
      >`
        SELECT DISTINCT ON (s."waterBodyId")
          s."waterBodyId", s."rechargeM3Yr", s."costInr", s."communityScore", w."areaM2"
        FROM "ScoreSnapshot" s
        JOIN "WaterBody" w ON w.id = s."waterBodyId"
        ORDER BY s."waterBodyId", s."computedAt" DESC
      `,
      prisma.projectLifecycle.findMany({
        include: {
          waterBody: {
            select: {
              id: true,
              name: true,
              type: true,
              state: true,
              district: { select: { name: true } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.mrvCertificate.findMany({
        include: { waterBody: { select: { name: true, state: true } } },
        orderBy: { issuedAt: "desc" },
        take: 20,
      }),
    ]);

    const totalRecharge = scores.reduce((a, b) => a + b.rechargeM3Yr, 0);
    const totalCost = scores.reduce((a, b) => a + b.costInr, 0);
    const avgCostPerM3 = totalRecharge > 0 ? Math.round((totalCost / totalRecharge) * 100) / 100 : null;

    // Transparent planning ratios: 55 L/person/day rural domestic (JJM norm) -> ~20 m3/person/yr; 4,500 m3/ha supplemental irrigation
    const estimatedPopulationServed = Math.round((totalRecharge * 0.35) / 20);
    const estimatedAgriHaSupported = Math.round((totalRecharge * 0.65) / 4500);

    const scenarios = [
      {
        label: "Below-Normal Monsoon (-25% Rainfall)",
        tag: "MODELLED_SCENARIO",
        rechargeM3Yr: Math.round(totalRecharge * 0.68),
        costPerM3Inr: totalRecharge > 0 ? Math.round((totalCost / (totalRecharge * 0.68)) * 100) / 100 : null,
      },
      {
        label: "Normal Monsoon Baseline (5-Yr NASA POWER Mean)",
        tag: "BASELINE_COMPUTED",
        rechargeM3Yr: Math.round(totalRecharge),
        costPerM3Inr: avgCostPerM3,
      },
      {
        label: "Above-Normal Monsoon (+25% Rainfall)",
        tag: "MODELLED_SCENARIO",
        rechargeM3Yr: Math.round(totalRecharge * 1.28),
        costPerM3Inr: totalRecharge > 0 ? Math.round((totalCost / (totalRecharge * 1.28)) * 100) / 100 : null,
      },
    ];

    return NextResponse.json({
      dbConnected: true,
      summary: {
        totalSites,
        restoredOrMonitoring,
        totalRechargeNormalM3Yr: Math.round(totalRecharge),
        totalCostInr: Math.round(totalCost),
        avgCostPerM3Inr: avgCostPerM3,
        estimatedPopulationServed,
        estimatedAgriHaSupported,
      },
      scenarios,
      projects,
      certificates,
    });
  } catch (err) {
    console.error("[/api/impact] GET failed:", err);
    return NextResponse.json({ dbConnected: false, summary: null, scenarios: [], projects: [], certificates: [] });
  }
}
