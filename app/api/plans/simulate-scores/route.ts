import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { computeRestorationCost } from "@/lib/hydro/cost";
import { optimizeRestorationBudget, type OptimizerCandidate } from "@/lib/hydro/optimizer";
import { computeRechargePotential } from "@/lib/hydro/recharge";
import { computeCohortScores, type CohortCandidateInput } from "@/lib/hydro/scoring";
import { apiError } from "@/lib/rbac";
import { loadActiveUnitRates, loadPlanningAssumptionsMap } from "@/lib/services/scoringService";
import { simulateSlidersSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = simulateSlidersSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid slider inputs", parsed.error.flatten());
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      mode: "ASSUMPTION (SLIDER)",
      scored: [],
      optimizer: {
        selected: [],
        totalCostInr: 0,
        expectedRechargeM3Yr: 0,
        weightedCostPerM3Inr: 0,
        unspentBudgetInr: parsed.data.budgetInr,
        algorithmVersion: "KNAPSACK_DP_V1",
      },
      dbConnected: false,
    });
  }

  const { districtId, rainfallMultiplierPct, desiltCostPerM3, rechargeCoeffMultiplier, budgetInr } =
    parsed.data;

  const [assumptions, rawRates, sites] = await Promise.all([
    loadPlanningAssumptionsMap(),
    loadActiveUnitRates(),
    prisma.waterBody.findMany({
      where: districtId ? { districtId } : undefined,
      orderBy: { areaM2: "desc" },
      take: 150,
    }),
  ]);

  const rates = rawRates.map((r) =>
    r.code === "DESILTATION_PER_M3" && desiltCostPerM3 !== undefined
      ? { ...r, rateInr: desiltCostPerM3, sourceCitation: `ASSUMPTION (SLIDER): INR ${desiltCostPerM3}/m3` }
      : r
  );

  const cohort: CohortCandidateInput[] = [];
  const siteNameMap = new Map<string, string>();

  for (const s of sites) {
    siteNameMap.set(s.id, s.name);
    const adjustedRainfall =
      s.rainfallMmYr !== null ? Math.max(0, s.rainfallMmYr * (1 + rainfallMultiplierPct / 100)) : null;

    const rechargeRes = computeRechargePotential(
      {
        areaM2: s.areaM2,
        catchmentAreaM2: s.catchmentAreaM2,
        slopePct: s.slopePct,
        soilHsg: s.soilHsg,
        rainfallMmYr: adjustedRainfall,
        siltationPct: s.siltationPct,
        encroachmentPct: s.encroachmentPct,
        structuralCondition: s.structuralCondition,
        communityDependency: s.communityDependency,
      },
      assumptions
    );

    if (rechargeRes.status !== "COMPLETE") continue;

    const scaledRecharge = {
      ...rechargeRes,
      rechargeM3Yr: Math.round(rechargeRes.rechargeM3Yr * rechargeCoeffMultiplier * 100) / 100,
    };

    const costRes = computeRestorationCost({
      areaM2: s.areaM2,
      siltationPct: s.siltationPct!,
      structuralCondition: s.structuralCondition!,
      state: s.state,
      rechargeM3Yr: scaledRecharge.rechargeM3Yr,
      rates,
      assumptions,
    });

    cohort.push({
      waterBodyId: s.id,
      areaM2: s.areaM2,
      catchmentAreaM2: s.catchmentAreaM2!,
      rainfallMmYr: adjustedRainfall!,
      soilHsg: s.soilHsg!,
      slopePct: s.slopePct!,
      siltationPct: s.siltationPct!,
      encroachmentPct: s.encroachmentPct!,
      structuralCondition: s.structuralCondition!,
      communityDependency: s.communityDependency!,
      rechargeResult: scaledRecharge,
      costResult: costRes,
    });
  }

  const scored = computeCohortScores(cohort);
  const candidates: OptimizerCandidate[] = scored.map((sc) => ({
    waterBodyId: sc.waterBodyId,
    name: siteNameMap.get(sc.waterBodyId) ?? sc.waterBodyId,
    costInr: sc.costInr,
    rechargeM3Yr: sc.rechargeM3Yr,
    compositeScore: sc.compositeScore,
    costPerM3Inr: sc.costPerM3Inr,
  }));

  const optimizer = optimizeRestorationBudget({ budgetInr, candidates });

  return NextResponse.json({
    mode: "ASSUMPTION (SLIDER)",
    sliders: { rainfallMultiplierPct, desiltCostPerM3, rechargeCoeffMultiplier, budgetInr },
    scored: scored.map((sc) => ({
      ...sc,
      name: siteNameMap.get(sc.waterBodyId) ?? sc.waterBodyId,
    })),
    optimizer,
    dbConnected: true,
  });
}
