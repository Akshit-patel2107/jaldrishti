import { describe, expect, it } from "vitest";
import { optimizeRestorationBudget, type OptimizerCandidate } from "@/lib/hydro/optimizer";
import { computeCanonicalSha256, verifyCanonicalSha256 } from "@/lib/mrv/hash";

function bruteForceMaxRecharge(candidates: OptimizerCandidate[], budgetInr: number): number {
  const n = candidates.length;
  let best = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    let cost = 0;
    let recharge = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        cost += candidates[i]!.costInr;
        recharge += candidates[i]!.rechargeM3Yr;
      }
    }
    if (cost <= budgetInr && recharge > best) {
      best = recharge;
    }
  }
  return best;
}

describe("0/1 Knapsack Budget Optimizer", () => {
  it("matches exact brute-force optimum on small N portfolios", () => {
    const candidates: OptimizerCandidate[] = [
      { waterBodyId: "w1", name: "Baoli 1", costInr: 420_000, rechargeM3Yr: 9_100, compositeScore: 81, costPerM3Inr: 46.15 },
      { waterBodyId: "w2", name: "Tank 2", costInr: 750_000, rechargeM3Yr: 16_800, compositeScore: 88, costPerM3Inr: 44.64 },
      { waterBodyId: "w3", name: "Kund 3", costInr: 310_000, rechargeM3Yr: 7_400, compositeScore: 76, costPerM3Inr: 41.89 },
      { waterBodyId: "w4", name: "Johad 4", costInr: 580_000, rechargeM3Yr: 12_200, compositeScore: 79, costPerM3Inr: 47.54 },
      { waterBodyId: "w5", name: "Pond 5", costInr: 190_000, rechargeM3Yr: 3_900, compositeScore: 68, costPerM3Inr: 48.72 },
      { waterBodyId: "w6", name: "Tank 6", costInr: 640_000, rechargeM3Yr: 14_500, compositeScore: 84, costPerM3Inr: 44.14 },
    ];

    const budget = 1_500_000;
    const result = optimizeRestorationBudget({ budgetInr: budget, candidates });
    const bruteOpt = bruteForceMaxRecharge(candidates, budget);

    expect(result.totalCostInr).toBeLessThanOrEqual(budget);
    expect(result.expectedRechargeM3Yr).toBeCloseTo(bruteOpt, 1);
    expect(result.unspentBudgetInr).toBe(budget - result.totalCostInr);
  });
});

describe("MRV Canonical SHA-256 Determinism", () => {
  it("produces identical SHA-256 regardless of object key order and floating noise", () => {
    const a = {
      waterBodyId: "wb-123",
      deltas: { deltaNdwi: 0.145678123, deltaSpread: 1200.5 },
      scenes: ["S2A_1", "S2B_2"],
    };
    const b = {
      scenes: ["S2A_1", "S2B_2"],
      waterBodyId: "wb-123",
      deltas: { deltaSpread: 1200.5000001, deltaNdwi: 0.1456784 },
    };

    const hashA = computeCanonicalSha256(a);
    const hashB = computeCanonicalSha256(b);
    expect(hashA).toBe(hashB);
    expect(verifyCanonicalSha256(b, hashA).valid).toBe(true);
    expect(verifyCanonicalSha256({ ...b, waterBodyId: "tampered" }, hashA).valid).toBe(false);
  });
});
