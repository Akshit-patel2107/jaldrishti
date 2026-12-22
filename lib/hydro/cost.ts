import type { PlanningAssumptionsMap } from "./recharge";

export interface UnitRateItem {
  code: string;
  label: string;
  unit: string;
  rateInr: number;
  state: string | null;
  effectiveFrom: string;
  sourceCitation: string;
}

export interface CostBreakdownLine {
  code: string;
  label: string;
  quantity: number;
  unit: string;
  rateInr: number;
  amountInr: number;
  sourceCitation: string;
  effectiveFrom: string;
}

export interface RestorationCostResult {
  siltVolumeM3: number;
  conditionCostMultiplier: number;
  lines: CostBreakdownLine[];
  subtotalInr: number;
  contingencyPct: number;
  contingencyInr: number;
  totalCostInr: number;
  costPerM3Inr: number;
}

function selectActiveRate(
  rates: UnitRateItem[],
  code: string,
  state: string
): UnitRateItem {
  const stateSpecific = rates.find(
    (r) => r.code === code && r.state?.toLowerCase() === state.toLowerCase()
  );
  if (stateSpecific) return stateSpecific;
  const national = rates.find((r) => r.code === code && r.state === null);
  if (national) return national;
  throw new Error(`Missing active UnitRate for code=${code}`);
}

export function computeRestorationCost(params: {
  areaM2: number;
  perimeterM?: number;
  siltationPct: number;
  structuralCondition: number;
  state: string;
  rechargeM3Yr: number;
  rates: UnitRateItem[];
  assumptions: PlanningAssumptionsMap;
}): RestorationCostResult {
  const {
    areaM2,
    perimeterM,
    siltationPct,
    structuralCondition,
    state,
    rechargeM3Yr,
    rates,
    assumptions,
  } = params;

  const desiltRate = selectActiveRate(rates, "DESILTATION_PER_M3", state);
  const repairRate = selectActiveRate(rates, "STRUCTURAL_REPAIR_PER_M2", state);
  const inletRate = selectActiveRate(rates, "INLET_OUTLET_REPAIR_LS", state);
  const fenceRate = selectActiveRate(rates, "FENCING_PER_M", state);
  const plantRate = selectActiveRate(rates, "PLANTATION_PER_HA", state);

  const effectiveAreaM2 = Math.max(areaM2, 50); // point stepwell minimal masonry footprint floor 50 m2
  const estPerimeterM = perimeterM ?? 4 * Math.sqrt(effectiveAreaM2);
  const areaHa = effectiveAreaM2 / 10_000;

  const siltVolumeM3 = effectiveAreaM2 * assumptions.AVG_SILT_DEPTH_M * (siltationPct / 100);
  const desiltAmount = siltVolumeM3 * desiltRate.rateInr;

  // Worse structural condition (1) requires heavier masonry/stone restoration (2.0x); condition 5 -> 1.0x
  const conditionCostMultiplier = 1 + (5 - structuralCondition) * 0.25;
  const repairAmount = effectiveAreaM2 * repairRate.rateInr * conditionCostMultiplier;

  const inletAmount = inletRate.rateInr;
  const fenceAmount = estPerimeterM * fenceRate.rateInr;
  const plantAmount = areaHa * plantRate.rateInr;

  const lines: CostBreakdownLine[] = [
    {
      code: desiltRate.code,
      label: desiltRate.label,
      quantity: Math.round(siltVolumeM3 * 100) / 100,
      unit: "m3",
      rateInr: desiltRate.rateInr,
      amountInr: Math.round(desiltAmount),
      sourceCitation: desiltRate.sourceCitation,
      effectiveFrom: desiltRate.effectiveFrom,
    },
    {
      code: repairRate.code,
      label: `${repairRate.label} (x${conditionCostMultiplier.toFixed(2)} condition factor)`,
      quantity: Math.round(effectiveAreaM2 * 100) / 100,
      unit: "m2",
      rateInr: repairRate.rateInr,
      amountInr: Math.round(repairAmount),
      sourceCitation: repairRate.sourceCitation,
      effectiveFrom: repairRate.effectiveFrom,
    },
    {
      code: inletRate.code,
      label: inletRate.label,
      quantity: 1,
      unit: "structure",
      rateInr: inletRate.rateInr,
      amountInr: Math.round(inletAmount),
      sourceCitation: inletRate.sourceCitation,
      effectiveFrom: inletRate.effectiveFrom,
    },
    {
      code: fenceRate.code,
      label: fenceRate.label,
      quantity: Math.round(estPerimeterM * 10) / 10,
      unit: "m",
      rateInr: fenceRate.rateInr,
      amountInr: Math.round(fenceAmount),
      sourceCitation: fenceRate.sourceCitation,
      effectiveFrom: fenceRate.effectiveFrom,
    },
    {
      code: plantRate.code,
      label: plantRate.label,
      quantity: Math.round(areaHa * 1000) / 1000,
      unit: "ha",
      rateInr: plantRate.rateInr,
      amountInr: Math.round(plantAmount),
      sourceCitation: plantRate.sourceCitation,
      effectiveFrom: plantRate.effectiveFrom,
    },
  ];

  const subtotalInr = lines.reduce((acc, l) => acc + l.amountInr, 0);
  const contingencyPct = assumptions.CONTINGENCY_PCT;
  const contingencyInr = Math.round(subtotalInr * (contingencyPct / 100));
  const rawTotal = subtotalInr + contingencyInr;
  const totalCostInr = Math.max(1000, Math.round(rawTotal / 1000) * 1000);
  const costPerM3Inr =
    rechargeM3Yr > 0 ? Math.round((totalCostInr / rechargeM3Yr) * 100) / 100 : Infinity;

  return {
    siltVolumeM3: Math.round(siltVolumeM3 * 100) / 100,
    conditionCostMultiplier,
    lines,
    subtotalInr,
    contingencyPct,
    contingencyInr,
    totalCostInr,
    costPerM3Inr,
  };
}
