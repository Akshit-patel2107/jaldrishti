import crypto from "node:crypto";
import { buildScoreExplanation, type ScoreExplanation } from "./explain";
import type { RestorationCostResult } from "./cost";
import type { RechargeComputationResult } from "./recharge";

export interface CohortCandidateInput {
  waterBodyId: string;
  areaM2: number;
  catchmentAreaM2: number;
  rainfallMmYr: number;
  soilHsg: string;
  slopePct: number;
  siltationPct: number;
  encroachmentPct: number;
  structuralCondition: number;
  communityDependency: number;
  rechargeResult: Extract<RechargeComputationResult, { status: "COMPLETE" }>;
  costResult: RestorationCostResult;
}

export interface ComputedSiteScore {
  waterBodyId: string;
  rechargeM3Yr: number;
  costInr: number;
  costPerM3Inr: number;
  rechargePotentialScore: number;
  costEfficiencyScore: number;
  feasibilityScore: number;
  communityScore: number;
  encroachmentRiskScore: number;
  compositeScore: number;
  rankInDistrict: number;
  formulaVersion: string;
  inputsHash: string;
  explanation: ScoreExplanation;
}

export function computePercentileRank(value: number, sortedAsc: number[]): number {
  const n = sortedAsc.length;
  if (n <= 1) return 100;
  let lessCount = 0;
  let equalCount = 0;
  for (const v of sortedAsc) {
    if (v < value) lessCount += 1;
    else if (v === value) equalCount += 1;
  }
  const avgRank = lessCount + (equalCount - 1) / 2;
  return Math.round((avgRank / (n - 1)) * 10000) / 100;
}

export function computeCohortScores(candidates: CohortCandidateInput[]): ComputedSiteScore[] {
  if (candidates.length === 0) return [];

  const sortedRecharge = candidates
    .map((c) => c.rechargeResult.rechargeM3Yr)
    .sort((a, b) => a - b);

  const sortedEfficiency = candidates
    .map((c) =>
      Number.isFinite(c.costResult.costPerM3Inr) && c.costResult.costPerM3Inr > 0
        ? 1 / c.costResult.costPerM3Inr
        : 0
    )
    .sort((a, b) => a - b);

  const preliminary = candidates.map((c) => {
    const rechargeM3Yr = c.rechargeResult.rechargeM3Yr;
    const costInr = c.costResult.totalCostInr;
    const costPerM3Inr = c.costResult.costPerM3Inr;

    const rechargePotentialScore = computePercentileRank(rechargeM3Yr, sortedRecharge);
    const efficiencyVal =
      Number.isFinite(costPerM3Inr) && costPerM3Inr > 0 ? 1 / costPerM3Inr : 0;
    const costEfficiencyScore = computePercentileRank(efficiencyVal, sortedEfficiency);

    const feasibilityScore =
      Math.round(
        (0.5 * (((c.structuralCondition - 1) / 4) * 100) +
          0.25 * (100 - c.siltationPct) +
          0.25 * (100 - c.encroachmentPct)) *
          100
      ) / 100;

    const communityScore = Math.round(((c.communityDependency - 1) / 4) * 100 * 100) / 100;
    const encroachmentRiskScore = Math.min(100, Math.max(0, Math.round(c.encroachmentPct * 100) / 100));

    const compositeScore =
      Math.round(
        (0.3 * rechargePotentialScore +
          0.25 * costEfficiencyScore +
          0.15 * feasibilityScore +
          0.15 * communityScore +
          0.15 * (100 - encroachmentRiskScore)) *
          100
      ) / 100;

    const explanation = buildScoreExplanation({
      rechargeResult: c.rechargeResult,
      costResult: c.costResult,
      scores: {
        rechargePotentialScore,
        costEfficiencyScore,
        feasibilityScore,
        communityScore,
        encroachmentRiskScore,
        compositeScore,
      },
      siteMetrics: {
        areaM2: c.areaM2,
        catchmentAreaM2: c.catchmentAreaM2,
        rainfallMmYr: c.rainfallMmYr,
        soilHsg: c.soilHsg,
        slopePct: c.slopePct,
        siltationPct: c.siltationPct,
        encroachmentPct: c.encroachmentPct,
        structuralCondition: c.structuralCondition,
        communityDependency: c.communityDependency,
      },
    });

    const canonicalInputs = JSON.stringify({
      waterBodyId: c.waterBodyId,
      formulaVersion: c.rechargeResult.formulaVersion,
      numericInputs: explanation.numericInputs,
      assumptionsUsed: explanation.assumptionsUsed,
    });
    const inputsHash = crypto.createHash("sha256").update(canonicalInputs).digest("hex");

    return {
      waterBodyId: c.waterBodyId,
      rechargeM3Yr,
      costInr,
      costPerM3Inr,
      rechargePotentialScore,
      costEfficiencyScore,
      feasibilityScore,
      communityScore,
      encroachmentRiskScore,
      compositeScore,
      rankInDistrict: 0,
      formulaVersion: c.rechargeResult.formulaVersion,
      inputsHash,
      explanation,
    };
  });

  preliminary.sort((a, b) => {
    if (b.compositeScore !== a.compositeScore) return b.compositeScore - a.compositeScore;
    if (a.costPerM3Inr !== b.costPerM3Inr) return a.costPerM3Inr - b.costPerM3Inr;
    return a.waterBodyId.localeCompare(b.waterBodyId);
  });

  return preliminary.map((item, idx) => ({
    ...item,
    rankInDistrict: idx + 1,
  }));
}
