export interface OptimizerCandidate {
  waterBodyId: string;
  name: string;
  costInr: number;
  rechargeM3Yr: number;
  compositeScore: number;
  costPerM3Inr: number;
}

export interface OptimizerSelectedItem extends OptimizerCandidate {
  rank: number;
}

export interface OptimizerOutput {
  selected: OptimizerSelectedItem[];
  totalCostInr: number;
  expectedRechargeM3Yr: number;
  weightedCostPerM3Inr: number;
  unspentBudgetInr: number;
  algorithmVersion: string;
}

function compareSelections(
  aRecharge: number,
  aCompositeSum: number,
  aCost: number,
  bRecharge: number,
  bCompositeSum: number,
  bCost: number
): number {
  if (Math.abs(aRecharge - bRecharge) > 1e-6) return aRecharge - bRecharge;
  if (Math.abs(aCompositeSum - bCompositeSum) > 1e-6) return aCompositeSum - bCompositeSum;
  return bCost - aCost; // lower cost preferred on exact tie
}

function solveExactBranchAndBound(
  candidates: OptimizerCandidate[],
  budgetInr: number
): OptimizerCandidate[] {
  const ordered = [...candidates].sort((a, b) => {
    const ratioA = a.costInr > 0 ? a.rechargeM3Yr / a.costInr : 0;
    const ratioB = b.costInr > 0 ? b.rechargeM3Yr / b.costInr : 0;
    if (ratioB !== ratioA) return ratioB - ratioA;
    return b.compositeScore - a.compositeScore;
  });

  let bestRecharge = -1;
  let bestComposite = -1;
  let bestCost = Infinity;
  let bestPicked: number[] = [];

  function upperBound(idx: number, remBudget: number, curRecharge: number): number {
    let bound = curRecharge;
    let rem = remBudget;
    for (let i = idx; i < ordered.length && rem > 0; i++) {
      const item = ordered[i]!;
      if (item.costInr <= rem) {
        bound += item.rechargeM3Yr;
        rem -= item.costInr;
      } else {
        bound += item.rechargeM3Yr * (rem / item.costInr);
        break;
      }
    }
    return bound;
  }

  function dfs(
    idx: number,
    remBudget: number,
    curRecharge: number,
    curComposite: number,
    curCost: number,
    picked: number[]
  ) {
    if (
      compareSelections(
        curRecharge,
        curComposite,
        curCost,
        bestRecharge,
        bestComposite,
        bestCost
      ) > 0
    ) {
      bestRecharge = curRecharge;
      bestComposite = curComposite;
      bestCost = curCost;
      bestPicked = [...picked];
    }

    if (idx >= ordered.length) return;
    if (upperBound(idx, remBudget, curRecharge) + 1e-6 < bestRecharge) return;

    const item = ordered[idx]!;
    if (item.costInr <= remBudget) {
      picked.push(idx);
      dfs(
        idx + 1,
        remBudget - item.costInr,
        curRecharge + item.rechargeM3Yr,
        curComposite + item.compositeScore,
        curCost + item.costInr,
        picked
      );
      picked.pop();
    }

    dfs(idx + 1, remBudget, curRecharge, curComposite, curCost, picked);
  }

  dfs(0, budgetInr, 0, 0, 0, []);
  return bestPicked.map((i) => ordered[i]!);
}

export function optimizeRestorationBudget(params: {
  budgetInr: number;
  candidates: OptimizerCandidate[];
}): OptimizerOutput {
  const { budgetInr, candidates } = params;
  const eligible = candidates
    .filter((c) => c.costInr > 0 && c.costInr <= budgetInr && c.rechargeM3Yr > 0)
    .sort((a, b) => a.waterBodyId.localeCompare(b.waterBodyId));

  if (eligible.length === 0 || budgetInr <= 0) {
    return {
      selected: [],
      totalCostInr: 0,
      expectedRechargeM3Yr: 0,
      weightedCostPerM3Inr: 0,
      unspentBudgetInr: Math.max(0, budgetInr),
      algorithmVersion: "KNAPSACK_DP_V1",
    };
  }

  const unitInr = budgetInr > 500_000_000 ? 100_000 : 10_000;
  const capacityUnits = Math.floor(budgetInr / unitInr);

  let chosen: OptimizerCandidate[];
  let algorithmVersion: string;

  if (capacityUnits <= 20_000) {
    algorithmVersion = "KNAPSACK_DP_V1";
    const n = eligible.length;
    const dpRecharge = new Float64Array(capacityUnits + 1);
    const dpComposite = new Float64Array(capacityUnits + 1);
    const dpCost = new Float64Array(capacityUnits + 1);
    // Store flat bitset/boolean table for exact backtracking
    const take = new Uint8Array(n * (capacityUnits + 1));

    for (let i = 0; i < n; i++) {
      const item = eligible[i]!;
      const w = Math.max(1, Math.ceil(item.costInr / unitInr));
      if (w > capacityUnits) continue;

      for (let cap = capacityUnits; cap >= w; cap--) {
        const candCost = dpCost[cap - w]! + item.costInr;
        if (candCost > budgetInr) continue;
        const candRecharge = dpRecharge[cap - w]! + item.rechargeM3Yr;
        const candComposite = dpComposite[cap - w]! + item.compositeScore;

        if (
          compareSelections(
            candRecharge,
            candComposite,
            candCost,
            dpRecharge[cap]!,
            dpComposite[cap]!,
            dpCost[cap]!
          ) > 0
        ) {
          dpRecharge[cap] = candRecharge;
          dpComposite[cap] = candComposite;
          dpCost[cap] = candCost;
          take[i * (capacityUnits + 1) + cap] = 1;
        }
      }
    }

    chosen = [];
    let remCap = capacityUnits;
    for (let i = n - 1; i >= 0; i--) {
      if (take[i * (capacityUnits + 1) + remCap] === 1) {
        const item = eligible[i]!;
        chosen.push(item);
        const w = Math.max(1, Math.ceil(item.costInr / unitInr));
        remCap -= w;
      }
    }
  } else {
    algorithmVersion = "KNAPSACK_BNB_V1";
    chosen = solveExactBranchAndBound(eligible, budgetInr);
  }

  chosen.sort((a, b) => {
    if (b.compositeScore !== a.compositeScore) return b.compositeScore - a.compositeScore;
    if (a.costPerM3Inr !== b.costPerM3Inr) return a.costPerM3Inr - b.costPerM3Inr;
    return a.waterBodyId.localeCompare(b.waterBodyId);
  });

  const selected: OptimizerSelectedItem[] = chosen.map((c, idx) => ({
    ...c,
    rank: idx + 1,
  }));

  const totalCostInr = selected.reduce((acc, s) => acc + s.costInr, 0);
  const expectedRechargeM3Yr =
    Math.round(selected.reduce((acc, s) => acc + s.rechargeM3Yr, 0) * 100) / 100;
  const weightedCostPerM3Inr =
    expectedRechargeM3Yr > 0
      ? Math.round((totalCostInr / expectedRechargeM3Yr) * 100) / 100
      : 0;

  return {
    selected,
    totalCostInr,
    expectedRechargeM3Yr,
    weightedCostPerM3Inr,
    unspentBudgetInr: Math.max(0, budgetInr - totalCostInr),
    algorithmVersion,
  };
}
