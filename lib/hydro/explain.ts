import type { RestorationCostResult } from "./cost";
import type { RechargeComputationResult } from "./recharge";

export interface ScoreExplanation {
  positiveDrivers: string[];
  riskFactors: string[];
  numericInputs: Record<string, number | string>;
  assumptionsUsed: Record<string, number>;
  costBreakdown: RestorationCostResult["lines"];
}

export function buildScoreExplanation(params: {
  rechargeResult: Extract<RechargeComputationResult, { status: "COMPLETE" }>;
  costResult: RestorationCostResult;
  scores: {
    rechargePotentialScore: number;
    costEfficiencyScore: number;
    feasibilityScore: number;
    communityScore: number;
    encroachmentRiskScore: number;
    compositeScore: number;
  };
  siteMetrics: {
    areaM2: number;
    catchmentAreaM2: number;
    rainfallMmYr: number;
    soilHsg: string;
    slopePct: number;
    siltationPct: number;
    encroachmentPct: number;
    structuralCondition: number;
    communityDependency: number;
  };
}): ScoreExplanation {
  const { rechargeResult, costResult, scores, siteMetrics } = params;

  const drivers: Array<{ score: number; label: string }> = [
    {
      score: scores.rechargePotentialScore,
      label: `Estimated recharge ${Math.round(rechargeResult.rechargeM3Yr).toLocaleString("en-IN")} m3/yr across ${(siteMetrics.catchmentAreaM2 / 10000).toFixed(2)} ha catchment`,
    },
    {
      score: scores.costEfficiencyScore,
      label: `High capital efficiency at INR ${costResult.costPerM3Inr.toFixed(1)} per m3/yr recharged`,
    },
    {
      score: scores.communityScore,
      label: `Community dependency level ${siteMetrics.communityDependency}/5 verified`,
    },
    {
      score: scores.feasibilityScore,
      label: `Structural feasibility score ${scores.feasibilityScore.toFixed(1)}/100 (condition ${siteMetrics.structuralCondition}/5)`,
    },
    {
      score: 100 - scores.encroachmentRiskScore,
      label: `Low perimeter encroachment (${siteMetrics.encroachmentPct.toFixed(0)}%) preserves storage footprint`,
    },
  ];

  drivers.sort((a, b) => b.score - a.score);
  const positiveDrivers = drivers.slice(0, 3).map((d) => d.label);

  const risks: Array<{ severity: number; label: string }> = [
    {
      severity: siteMetrics.siltationPct,
      label: `Siltation loss of ${siteMetrics.siltationPct.toFixed(0)}% reduces live storage depth`,
    },
    {
      severity: siteMetrics.encroachmentPct,
      label: `Encroachment pressure of ${siteMetrics.encroachmentPct.toFixed(0)}% threatens catchment inflow`,
    },
    {
      severity: (5 - siteMetrics.structuralCondition) * 20,
      label: `Masonry & embankment degradation (condition ${siteMetrics.structuralCondition}/5) increases repair scope`,
    },
    {
      severity: rechargeResult.infiltrationFactor < 0.18 ? 65 : 20,
      label: `HSG ${siteMetrics.soilHsg} infiltration factor (${rechargeResult.infiltrationFactor}) constrains percolation rate`,
    },
  ];

  risks.sort((a, b) => b.severity - a.severity);
  const riskFactors = risks.slice(0, 2).map((r) => r.label);

  return {
    positiveDrivers,
    riskFactors,
    numericInputs: {
      areaM2: siteMetrics.areaM2,
      catchmentAreaM2: siteMetrics.catchmentAreaM2,
      rainfallMmYr: siteMetrics.rainfallMmYr,
      annualRunoffMm: rechargeResult.runoff.annualRunoffMm,
      availableWaterMm: rechargeResult.availableWaterMm,
      curveNumber: rechargeResult.runoff.cn,
      soilHsg: siteMetrics.soilHsg,
      slopePct: siteMetrics.slopePct,
      siltationPct: siteMetrics.siltationPct,
      encroachmentPct: siteMetrics.encroachmentPct,
      structuralCondition: siteMetrics.structuralCondition,
      communityDependency: siteMetrics.communityDependency,
      totalCostInr: costResult.totalCostInr,
      rechargeM3Yr: rechargeResult.rechargeM3Yr,
    },
    assumptionsUsed: { ...rechargeResult.assumptionsUsed },
    costBreakdown: costResult.lines,
  };
}
