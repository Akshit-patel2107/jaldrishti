import {
  computeScsCnAnnualApproximation,
  computeScsCnDailyRunoff,
  getCurveNumber,
  inferLandCoverFromOsmTags,
  type ScsRunoffResult,
} from "./scsCn";
import { getInfiltrationFactor, type HydrologicSoilGroup } from "./soil";

export const HYDRO_FORMULA_VERSION = "HYDRO_V1_2026";

export interface RechargeInputs {
  areaM2: number | null;
  catchmentAreaM2: number | null;
  slopePct: number | null;
  soilHsg: string | null;
  rainfallMmYr: number | null;
  siltationPct: number | null;
  encroachmentPct: number | null;
  structuralCondition: number | null;
  communityDependency: number | null;
  osmTags?: Record<string, string>;
  dailyPrecipMm?: Array<{ date: string; precipMm: number }>;
  validRainfallYears?: number;
}

export interface PlanningAssumptionsMap {
  AVG_SILT_DEPTH_M: number;
  STORAGE_DEPTH_M: number;
  CAPTURE_EFFICIENCY: number;
  ET_PROXY_MM: number;
  CONTINGENCY_PCT: number;
  DEFAULT_CN_VALUE: number;
}

export type RechargeComputationResult =
  | {
      status: "ENRICHMENT_INCOMPLETE";
      missingFields: string[];
    }
  | {
      status: "COMPLETE";
      formulaVersion: string;
      runoff: ScsRunoffResult;
      availableWaterMm: number;
      infiltrationFactor: number;
      rechargeCatchmentM3: number;
      directCaptureM3: number;
      siltationLoss: number;
      encroachmentLoss: number;
      conditionFactor: number;
      rechargeM3Yr: number;
      assumptionsUsed: PlanningAssumptionsMap;
    };

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function getMissingRequiredHydroFields(inputs: RechargeInputs): string[] {
  const missing: string[] = [];
  if (inputs.areaM2 === null || !Number.isFinite(inputs.areaM2)) missing.push("areaM2");
  if (inputs.catchmentAreaM2 === null || !Number.isFinite(inputs.catchmentAreaM2)) {
    missing.push("catchmentAreaM2");
  }
  if (inputs.slopePct === null || !Number.isFinite(inputs.slopePct)) missing.push("slopePct");
  if (!inputs.soilHsg || !["A", "B", "C", "D"].includes(inputs.soilHsg)) missing.push("soilHsg");
  if (inputs.rainfallMmYr === null || !Number.isFinite(inputs.rainfallMmYr)) {
    missing.push("rainfallMmYr");
  }
  if (inputs.siltationPct === null || !Number.isFinite(inputs.siltationPct)) {
    missing.push("siltationPct (field survey / validation required)");
  }
  if (inputs.encroachmentPct === null || !Number.isFinite(inputs.encroachmentPct)) {
    missing.push("encroachmentPct (field survey / validation required)");
  }
  if (
    inputs.structuralCondition === null ||
    !Number.isFinite(inputs.structuralCondition) ||
    inputs.structuralCondition < 1 ||
    inputs.structuralCondition > 5
  ) {
    missing.push("structuralCondition (1-5 field assessment required)");
  }
  if (
    inputs.communityDependency === null ||
    !Number.isFinite(inputs.communityDependency) ||
    inputs.communityDependency < 1 ||
    inputs.communityDependency > 5
  ) {
    missing.push("communityDependency (1-5 community assessment required)");
  }
  return missing;
}

export function computeRechargePotential(
  inputs: RechargeInputs,
  assumptions: PlanningAssumptionsMap
): RechargeComputationResult {
  const missingFields = getMissingRequiredHydroFields(inputs);
  if (missingFields.length > 0) {
    return { status: "ENRICHMENT_INCOMPLETE", missingFields };
  }

  const areaM2 = inputs.areaM2!;
  const catchmentAreaM2 = inputs.catchmentAreaM2!;
  const slopePct = inputs.slopePct!;
  const hsg = inputs.soilHsg as HydrologicSoilGroup;
  const rainfallMmYr = inputs.rainfallMmYr!;
  const siltationPct = inputs.siltationPct!;
  const encroachmentPct = inputs.encroachmentPct!;
  const structuralCondition = inputs.structuralCondition!;

  const { landCover, inferredFromTags } = inferLandCoverFromOsmTags(inputs.osmTags ?? {});
  const { cn, sourceNote } = getCurveNumber({
    hsg,
    landCover,
    inferredFromTags,
    defaultCnAssumption: assumptions.DEFAULT_CN_VALUE,
  });

  const runoff =
    inputs.dailyPrecipMm && inputs.dailyPrecipMm.length > 0 && inputs.validRainfallYears
      ? computeScsCnDailyRunoff({
          cn,
          cnSourceNote: sourceNote,
          catchmentAreaM2,
          slopePct,
          dailyPrecipMm: inputs.dailyPrecipMm,
          validYears: inputs.validRainfallYears,
        })
      : computeScsCnAnnualApproximation({
          cn,
          cnSourceNote: sourceNote,
          catchmentAreaM2,
          slopePct,
          rainfallMmYr,
        });

  const availableWaterMm = Math.max(0, rainfallMmYr - runoff.annualRunoffMm - assumptions.ET_PROXY_MM);
  const infiltrationFactor = getInfiltrationFactor(hsg);
  const rechargeCatchmentM3 =
    catchmentAreaM2 *
    (availableWaterMm / 1000) *
    infiltrationFactor *
    Math.min(1.15, runoff.slopeFactor);

  const siltationLoss = clamp(siltationPct / 100, 0, 0.95);
  const encroachmentLoss = clamp(encroachmentPct / 100, 0, 0.95);

  const directCaptureM3 =
    areaM2 *
    assumptions.STORAGE_DEPTH_M *
    assumptions.CAPTURE_EFFICIENCY *
    (1 - siltationLoss) *
    (1 - encroachmentLoss);

  // Condition 1 -> 0.55, Condition 5 -> 1.00
  const conditionFactor = 0.55 + 0.1125 * (structuralCondition - 1);

  const rechargeM3Yr =
    (rechargeCatchmentM3 + directCaptureM3) *
    (1 - siltationLoss * 0.5) *
    (1 - encroachmentLoss * 0.5) *
    conditionFactor;

  return {
    status: "COMPLETE",
    formulaVersion: HYDRO_FORMULA_VERSION,
    runoff,
    availableWaterMm: Math.round(availableWaterMm * 100) / 100,
    infiltrationFactor,
    rechargeCatchmentM3: Math.round(rechargeCatchmentM3 * 100) / 100,
    directCaptureM3: Math.round(directCaptureM3 * 100) / 100,
    siltationLoss: Math.round(siltationLoss * 10000) / 10000,
    encroachmentLoss: Math.round(encroachmentLoss * 10000) / 10000,
    conditionFactor: Math.round(conditionFactor * 10000) / 10000,
    rechargeM3Yr: Math.round(rechargeM3Yr * 100) / 100,
    assumptionsUsed: assumptions,
  };
}
