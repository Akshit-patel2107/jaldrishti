import { describe, expect, it } from "vitest";
import { computeRestorationCost, type UnitRateItem } from "@/lib/hydro/cost";
import { computeRechargePotential, type PlanningAssumptionsMap } from "@/lib/hydro/recharge";
import { computeCohortScores } from "@/lib/hydro/scoring";

const ASSUMPTIONS: PlanningAssumptionsMap = {
  AVG_SILT_DEPTH_M: 1.2,
  STORAGE_DEPTH_M: 2.5,
  CAPTURE_EFFICIENCY: 0.75,
  ET_PROXY_MM: 420,
  CONTINGENCY_PCT: 10,
  DEFAULT_CN_VALUE: 78,
};

const RATES: UnitRateItem[] = [
  {
    code: "DESILTATION_PER_M3",
    label: "Desiltation",
    unit: "INR/m3",
    rateInr: 185,
    state: null,
    effectiveFrom: "2025-04-01T00:00:00.000Z",
    sourceCitation: "CPWD SOR",
  },
  {
    code: "STRUCTURAL_REPAIR_PER_M2",
    label: "Masonry Repair",
    unit: "INR/m2",
    rateInr: 1450,
    state: null,
    effectiveFrom: "2025-04-01T00:00:00.000Z",
    sourceCitation: "CPWD SOR",
  },
  {
    code: "INLET_OUTLET_REPAIR_LS",
    label: "Weir Repair",
    unit: "INR",
    rateInr: 65000,
    state: null,
    effectiveFrom: "2025-04-01T00:00:00.000Z",
    sourceCitation: "State MI SOR",
  },
  {
    code: "FENCING_PER_M",
    label: "Fencing",
    unit: "INR/m",
    rateInr: 850,
    state: null,
    effectiveFrom: "2025-04-01T00:00:00.000Z",
    sourceCitation: "CPWD SOR",
  },
  {
    code: "PLANTATION_PER_HA",
    label: "Plantation",
    unit: "INR/ha",
    rateInr: 115000,
    state: null,
    effectiveFrom: "2025-04-01T00:00:00.000Z",
    sourceCitation: "Watershed Norm",
  },
];

describe("Recharge, Cost & Cohort Scoring", () => {
  it("refuses silent guessing when survey measurements are missing", () => {
    const res = computeRechargePotential(
      {
        areaM2: 4000,
        catchmentAreaM2: 120_000,
        slopePct: 2.5,
        soilHsg: "B",
        rainfallMmYr: 720,
        siltationPct: null,
        encroachmentPct: null,
        structuralCondition: null,
        communityDependency: null,
      },
      ASSUMPTIONS
    );

    expect(res.status).toBe("ENRICHMENT_INCOMPLETE");
    if (res.status === "ENRICHMENT_INCOMPLETE") {
      expect(res.missingFields.length).toBe(4);
    }
  });

  it("computes deterministic recharge, itemized cost rounded to INR 1000, and weighted cohort score", () => {
    const r1 = computeRechargePotential(
      {
        areaM2: 5000,
        catchmentAreaM2: 200_000,
        slopePct: 3,
        soilHsg: "B",
        rainfallMmYr: 760,
        siltationPct: 30,
        encroachmentPct: 10,
        structuralCondition: 4,
        communityDependency: 5,
      },
      ASSUMPTIONS
    );
    const r2 = computeRechargePotential(
      {
        areaM2: 2000,
        catchmentAreaM2: 80_000,
        slopePct: 2,
        soilHsg: "C",
        rainfallMmYr: 680,
        siltationPct: 60,
        encroachmentPct: 40,
        structuralCondition: 2,
        communityDependency: 2,
      },
      ASSUMPTIONS
    );

    expect(r1.status).toBe("COMPLETE");
    expect(r2.status).toBe("COMPLETE");
    if (r1.status !== "COMPLETE" || r2.status !== "COMPLETE") return;

    const c1 = computeRestorationCost({
      areaM2: 5000,
      siltationPct: 30,
      structuralCondition: 4,
      state: "Rajasthan",
      rechargeM3Yr: r1.rechargeM3Yr,
      rates: RATES,
      assumptions: ASSUMPTIONS,
    });
    const c2 = computeRestorationCost({
      areaM2: 2000,
      siltationPct: 60,
      structuralCondition: 2,
      state: "Rajasthan",
      rechargeM3Yr: r2.rechargeM3Yr,
      rates: RATES,
      assumptions: ASSUMPTIONS,
    });

    expect(c1.totalCostInr % 1000).toBe(0);
    expect(c1.lines).toHaveLength(5);

    const scores = computeCohortScores([
      {
        waterBodyId: "site-a",
        areaM2: 5000,
        catchmentAreaM2: 200_000,
        rainfallMmYr: 760,
        soilHsg: "B",
        slopePct: 3,
        siltationPct: 30,
        encroachmentPct: 10,
        structuralCondition: 4,
        communityDependency: 5,
        rechargeResult: r1,
        costResult: c1,
      },
      {
        waterBodyId: "site-b",
        areaM2: 2000,
        catchmentAreaM2: 80_000,
        rainfallMmYr: 680,
        soilHsg: "C",
        slopePct: 2,
        siltationPct: 60,
        encroachmentPct: 40,
        structuralCondition: 2,
        communityDependency: 2,
        rechargeResult: r2,
        costResult: c2,
      },
    ]);

    expect(scores).toHaveLength(2);
    expect(scores[0]!.waterBodyId).toBe("site-a");
    expect(scores[0]!.rankInDistrict).toBe(1);
    expect(scores[1]!.rankInDistrict).toBe(2);
    expect(scores[0]!.compositeScore).toBeGreaterThan(scores[1]!.compositeScore);
    expect(scores[0]!.explanation.positiveDrivers).toHaveLength(3);
    expect(scores[0]!.explanation.riskFactors).toHaveLength(2);
  });
});
