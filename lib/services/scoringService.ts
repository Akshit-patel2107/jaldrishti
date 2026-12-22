import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { computeRestorationCost, type UnitRateItem } from "../hydro/cost";
import {
  computeRechargePotential,
  type PlanningAssumptionsMap,
} from "../hydro/recharge";
import { computeCohortScores, type CohortCandidateInput } from "../hydro/scoring";

export async function loadPlanningAssumptionsMap(): Promise<PlanningAssumptionsMap> {
  const rows = await prisma.planningAssumption.findMany();
  const byKey = new Map(rows.map((r) => [r.key, r.valueNumeric]));

  const required = [
    "AVG_SILT_DEPTH_M",
    "STORAGE_DEPTH_M",
    "CAPTURE_EFFICIENCY",
    "ET_PROXY_MM",
    "CONTINGENCY_PCT",
    "DEFAULT_CN_VALUE",
  ] as const;

  for (const key of required) {
    if (!byKey.has(key)) {
      throw new Error(`Missing required PlanningAssumption: ${key}. Seed database first.`);
    }
  }

  return {
    AVG_SILT_DEPTH_M: byKey.get("AVG_SILT_DEPTH_M")!,
    STORAGE_DEPTH_M: byKey.get("STORAGE_DEPTH_M")!,
    CAPTURE_EFFICIENCY: byKey.get("CAPTURE_EFFICIENCY")!,
    ET_PROXY_MM: byKey.get("ET_PROXY_MM")!,
    CONTINGENCY_PCT: byKey.get("CONTINGENCY_PCT")!,
    DEFAULT_CN_VALUE: byKey.get("DEFAULT_CN_VALUE")!,
  };
}

export async function loadActiveUnitRates(): Promise<UnitRateItem[]> {
  const rows = await prisma.unitRate.findMany({
    where: { isActive: true },
    orderBy: { effectiveFrom: "desc" },
  });
  return rows.map((r) => ({
    code: r.code,
    label: r.label,
    unit: r.unit,
    rateInr: r.rateInr,
    state: r.state,
    effectiveFrom: r.effectiveFrom.toISOString(),
    sourceCitation: r.sourceCitation,
  }));
}

export async function recomputeDistrictScores(districtId: string): Promise<{
  scoredCount: number;
  incompleteCount: number;
  incompleteSites: Array<{ waterBodyId: string; missingFields: string[] }>;
}> {
  const [assumptions, rates, sites] = await Promise.all([
    loadPlanningAssumptionsMap(),
    loadActiveUnitRates(),
    prisma.waterBody.findMany({
      where: { districtId },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const cohort: CohortCandidateInput[] = [];
  const incompleteSites: Array<{ waterBodyId: string; missingFields: string[] }> = [];

  for (const site of sites) {
    const prov = (site.provenanceJson ?? {}) as {
      osmTags?: Record<string, string>;
      dailyPrecipMm?: Array<{ date: string; precipMm: number }>;
      validRainfallYears?: number;
    };

    const rechargeRes = computeRechargePotential(
      {
        areaM2: site.areaM2,
        catchmentAreaM2: site.catchmentAreaM2,
        slopePct: site.slopePct,
        soilHsg: site.soilHsg,
        rainfallMmYr: site.rainfallMmYr,
        siltationPct: site.siltationPct,
        encroachmentPct: site.encroachmentPct,
        structuralCondition: site.structuralCondition,
        communityDependency: site.communityDependency,
        osmTags: prov.osmTags,
        dailyPrecipMm: prov.dailyPrecipMm,
        validRainfallYears: prov.validRainfallYears,
      },
      assumptions
    );

    if (rechargeRes.status === "ENRICHMENT_INCOMPLETE") {
      incompleteSites.push({
        waterBodyId: site.id,
        missingFields: rechargeRes.missingFields,
      });
      continue;
    }

    const costRes = computeRestorationCost({
      areaM2: site.areaM2,
      siltationPct: site.siltationPct!,
      structuralCondition: site.structuralCondition!,
      state: site.state,
      rechargeM3Yr: rechargeRes.rechargeM3Yr,
      rates,
      assumptions,
    });

    cohort.push({
      waterBodyId: site.id,
      areaM2: site.areaM2,
      catchmentAreaM2: site.catchmentAreaM2!,
      rainfallMmYr: site.rainfallMmYr!,
      soilHsg: site.soilHsg!,
      slopePct: site.slopePct!,
      siltationPct: site.siltationPct!,
      encroachmentPct: site.encroachmentPct!,
      structuralCondition: site.structuralCondition!,
      communityDependency: site.communityDependency!,
      rechargeResult: rechargeRes,
      costResult: costRes,
    });
  }

  const computed = computeCohortScores(cohort);

  if (computed.length > 0) {
    await prisma.$transaction(
      computed.map((s) =>
        prisma.scoreSnapshot.create({
          data: {
            waterBodyId: s.waterBodyId,
            rechargeM3Yr: s.rechargeM3Yr,
            costInr: s.costInr,
            costPerM3Inr: s.costPerM3Inr,
            rechargePotentialScore: s.rechargePotentialScore,
            costEfficiencyScore: s.costEfficiencyScore,
            feasibilityScore: s.feasibilityScore,
            communityScore: s.communityScore,
            encroachmentRiskScore: s.encroachmentRiskScore,
            compositeScore: s.compositeScore,
            rankInDistrict: s.rankInDistrict,
            explanationJson: s.explanation as unknown as Prisma.InputJsonValue,
            formulaVersion: s.formulaVersion,
            inputsHash: s.inputsHash,
          },
        })
      )
    );
  }

  return {
    scoredCount: computed.length,
    incompleteCount: incompleteSites.length,
    incompleteSites,
  };
}
