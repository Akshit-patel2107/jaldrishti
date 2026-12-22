import type { HydrologicSoilGroup } from "./soil";

export type LandCoverClass =
  | "WATER_SURFACE"
  | "URBAN_MIXED"
  | "CROPLAND"
  | "SCRUB_PASTURE"
  | "FOREST_WOODLAND"
  | "BARE_ROCK";

/**
 * USDA TR-55 Runoff Curve Numbers (AMC-II normal antecedent moisture)
 */
export const TR55_CURVE_NUMBERS: Record<LandCoverClass, Record<HydrologicSoilGroup, number>> = {
  WATER_SURFACE: { A: 98, B: 98, C: 98, D: 98 },
  URBAN_MIXED: { A: 77, B: 85, C: 90, D: 92 },
  CROPLAND: { A: 67, B: 78, C: 85, D: 89 },
  SCRUB_PASTURE: { A: 49, B: 69, C: 79, D: 84 },
  FOREST_WOODLAND: { A: 36, B: 60, C: 73, D: 79 },
  BARE_ROCK: { A: 77, B: 86, C: 91, D: 94 },
};

export function inferLandCoverFromOsmTags(tags: Record<string, string>): {
  landCover: LandCoverClass;
  inferredFromTags: boolean;
} {
  const landuse = (tags.landuse ?? "").toLowerCase();
  const natural = (tags.natural ?? "").toLowerCase();
  const surface = (tags.surface ?? "").toLowerCase();

  if (/residential|commercial|industrial|retail/.test(landuse) || /paved|asphalt|concrete/.test(surface)) {
    return { landCover: "URBAN_MIXED", inferredFromTags: true };
  }
  if (/farmland|orchard|vineyard|meadow/.test(landuse)) {
    return { landCover: "CROPLAND", inferredFromTags: true };
  }
  if (/forest|wood/.test(landuse) || /wood|scrub|heath/.test(natural)) {
    return { landCover: "FOREST_WOODLAND", inferredFromTags: true };
  }
  if (/grass|scrub|grassland/.test(landuse) || /grassland/.test(natural)) {
    return { landCover: "SCRUB_PASTURE", inferredFromTags: true };
  }
  if (/bare_rock|scree|sand/.test(natural)) {
    return { landCover: "BARE_ROCK", inferredFromTags: true };
  }
  return { landCover: "SCRUB_PASTURE", inferredFromTags: false };
}

export function getCurveNumber(params: {
  hsg: HydrologicSoilGroup;
  landCover: LandCoverClass;
  inferredFromTags: boolean;
  defaultCnAssumption?: number;
}): { cn: number; sourceNote: string } {
  const { hsg, landCover, inferredFromTags, defaultCnAssumption } = params;
  if (!inferredFromTags && defaultCnAssumption !== undefined) {
    // Blend or adjust default CN slightly by HSG offset while keeping assumption explicit
    const clamped = Math.min(98, Math.max(30, defaultCnAssumption));
    return {
      cn: clamped,
      sourceNote: `Planning assumption DEFAULT_CN_VALUE=${clamped} (OSM catchment landuse unmapped)`,
    };
  }
  const cn = TR55_CURVE_NUMBERS[landCover][hsg];
  return {
    cn,
    sourceNote: `USDA TR-55 table (${landCover}, HSG ${hsg})`,
  };
}

export interface ScsRunoffResult {
  cn: number;
  cnSourceNote: string;
  retentionSMm: number;
  initialAbstractionIaMm: number;
  annualRunoffMm: number;
  slopeFactor: number;
  runoffM3Yr: number;
  method: "DAILY_SERIES" | "MONTHLY_APPROXIMATION";
}

export function computeScsCnDailyRunoff(params: {
  cn: number;
  cnSourceNote: string;
  catchmentAreaM2: number;
  slopePct: number;
  dailyPrecipMm: Array<{ date: string; precipMm: number }>;
  validYears: number;
}): ScsRunoffResult {
  const { cn, cnSourceNote, catchmentAreaM2, slopePct, dailyPrecipMm, validYears } = params;
  const sMm = 25400 / cn - 254;
  const iaMm = 0.2 * sMm;

  let totalRunoffMm = 0;
  for (const day of dailyPrecipMm) {
    const p = day.precipMm;
    if (p > iaMm) {
      const num = p - iaMm;
      totalRunoffMm += (num * num) / (num + sMm);
    }
  }

  const years = Math.max(1, validYears);
  const annualRunoffMm = totalRunoffMm / years;
  const slopeFactor = 1 + Math.min(Math.max(slopePct, 0) / 100, 0.35);
  const runoffM3Yr = catchmentAreaM2 * (annualRunoffMm / 1000) * slopeFactor;

  return {
    cn,
    cnSourceNote,
    retentionSMm: Math.round(sMm * 100) / 100,
    initialAbstractionIaMm: Math.round(iaMm * 100) / 100,
    annualRunoffMm: Math.round(annualRunoffMm * 100) / 100,
    slopeFactor: Math.round(slopeFactor * 10000) / 10000,
    runoffM3Yr: Math.round(runoffM3Yr * 100) / 100,
    method: "DAILY_SERIES",
  };
}

/**
 * Documented fallback when only annual rainfall mean is stored (no cached daily series).
 * Distributes monsoon rainfall across 24 representative storm events (75% in monsoon).
 */
export function computeScsCnAnnualApproximation(params: {
  cn: number;
  cnSourceNote: string;
  catchmentAreaM2: number;
  slopePct: number;
  rainfallMmYr: number;
}): ScsRunoffResult {
  const { cn, cnSourceNote, catchmentAreaM2, slopePct, rainfallMmYr } = params;
  const sMm = 25400 / cn - 254;
  const iaMm = 0.2 * sMm;

  const monsoonEvents = 18;
  const dryEvents = 6;
  const monsoonEventMm = (rainfallMmYr * 0.78) / monsoonEvents;
  const dryEventMm = (rainfallMmYr * 0.22) / dryEvents;

  const eventQ = (p: number) => (p > iaMm ? Math.pow(p - iaMm, 2) / (p - iaMm + sMm) : 0);
  const annualRunoffMm = monsoonEvents * eventQ(monsoonEventMm) + dryEvents * eventQ(dryEventMm);

  const slopeFactor = 1 + Math.min(Math.max(slopePct, 0) / 100, 0.35);
  const runoffM3Yr = catchmentAreaM2 * (annualRunoffMm / 1000) * slopeFactor;

  return {
    cn,
    cnSourceNote,
    retentionSMm: Math.round(sMm * 100) / 100,
    initialAbstractionIaMm: Math.round(iaMm * 100) / 100,
    annualRunoffMm: Math.round(annualRunoffMm * 100) / 100,
    slopeFactor: Math.round(slopeFactor * 10000) / 10000,
    runoffM3Yr: Math.round(runoffM3Yr * 100) / 100,
    method: "MONTHLY_APPROXIMATION",
  };
}
