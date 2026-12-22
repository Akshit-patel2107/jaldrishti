export type HydrologicSoilGroup = "A" | "B" | "C" | "D";

export type UsdaTextureClass =
  | "Sand"
  | "Loamy Sand"
  | "Sandy Loam"
  | "Loam"
  | "Silt Loam"
  | "Silt"
  | "Sandy Clay Loam"
  | "Clay Loam"
  | "Silty Clay Loam"
  | "Sandy Clay"
  | "Silty Clay"
  | "Clay";

export const HSG_INFILTRATION_FACTORS: Record<HydrologicSoilGroup, number> = {
  A: 0.32,
  B: 0.24,
  C: 0.16,
  D: 0.1,
};

/**
 * Standard USDA Soil Texture Triangle classification using sand%, silt%, clay%.
 * Inputs are normalized to sum to 100% if minor rounding drift exists.
 */
export function classifyUsdaSoilTexture(
  sandPct: number,
  siltPct: number,
  clayPct: number
): UsdaTextureClass {
  const sum = sandPct + siltPct + clayPct;
  const sand = sum > 0 ? (sandPct / sum) * 100 : 0;
  const silt = sum > 0 ? (siltPct / sum) * 100 : 0;
  const clay = sum > 0 ? (clayPct / sum) * 100 : 0;

  if (clay >= 40) {
    if (sand <= 45 && silt < 40) return "Clay";
    if (silt >= 40) return "Silty Clay";
    return "Sandy Clay";
  }

  if (clay >= 27 && clay < 40) {
    if (sand > 20 && sand <= 45) return "Clay Loam";
    if (sand <= 20) return "Silty Clay Loam";
    return "Sandy Clay Loam";
  }

  if (clay >= 20 && clay < 27 && sand > 45 && silt < 28) {
    return "Sandy Clay Loam";
  }

  if (silt >= 80 && clay < 12) return "Silt";
  if ((silt >= 50 && clay >= 12 && clay < 27) || (silt >= 50 && silt < 80 && clay < 12)) {
    return "Silt Loam";
  }

  if (clay >= 7 && clay < 27 && silt >= 28 && silt < 50 && sand <= 52) {
    return "Loam";
  }

  if ((clay < 20 && sand > 52 && silt + 2 * clay >= 30) || (clay < 7 && silt < 50 && sand >= 43)) {
    if (sand >= 85 && silt + 1.5 * clay < 15) return "Sand";
    if (sand >= 70 && sand <= 90 && silt + 1.5 * clay >= 15 && silt + 2 * clay < 30) {
      return "Loamy Sand";
    }
    return "Sandy Loam";
  }

  if (sand >= 85 && silt + 1.5 * clay < 15) return "Sand";
  if (sand >= 70 && silt + 2 * clay < 30) return "Loamy Sand";
  return "Loam";
}

/**
 * Maps USDA texture class to Hydrologic Soil Group (HSG A-D).
 * Labeled in provenance as "Derived HSG from SoilGrids 0-5cm texture".
 */
export function deriveHsgFromTexture(texture: UsdaTextureClass): HydrologicSoilGroup {
  switch (texture) {
    case "Sand":
    case "Loamy Sand":
      return "A";
    case "Sandy Loam":
    case "Loam":
    case "Silt Loam":
    case "Silt":
      return "B";
    case "Sandy Clay Loam":
    case "Clay Loam":
    case "Silty Clay Loam":
      return "C";
    case "Sandy Clay":
    case "Silty Clay":
    case "Clay":
      return "D";
  }
}

export function getInfiltrationFactor(hsg: HydrologicSoilGroup): number {
  return HSG_INFILTRATION_FACTORS[hsg];
}
