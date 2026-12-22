"use client";

import { ArrowUpRight, Download, Loader2, Play, Save, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { KpiTile } from "@/components/data/KpiTile";
import { GlassCard } from "@/components/glass/GlassCard";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { formatCompactInr, formatInr, formatNumber } from "@/lib/utils";

interface DistrictOption {
  id: string;
  name: string;
  state: string;
}

interface OptimizeResult {
  district: DistrictOption;
  eligibleCount: number;
  ineligibleCount: number;
  budgetInr: number;
  selected: Array<{
    rank: number;
    waterBodyId: string;
    name: string;
    costInr: number;
    rechargeM3Yr: number;
    compositeScore: number;
    costPerM3Inr: number;
  }>;
  totalCostInr: number;
  expectedRechargeM3Yr: number;
  weightedCostPerM3Inr: number;
  unspentBudgetInr: number;
  algorithmVersion: string;
  plan?: { id: string; name: string };
}

interface SavedPlanSummary {
  id: string;
  name: string;
  budgetInr: number;
  totalCostInr: number;
  expectedRechargeM3Yr: number;
  weightedCostPerM3Inr: number;
  createdAt: string;
  district: { name: string; state: string };
  _count: { items: number };
}

function PipelinePageInner() {
  const searchParams = useSearchParams();
  const initialDistrictId = searchParams.get("districtId") ?? "";

  const [districts, setDistricts] = useState<DistrictOption[]>([]);
  const [districtId, setDistrictId] = useState(initialDistrictId);
  const [budgetInr, setBudgetInr] = useState(5_000_000);
  const [minComposite, setMinComposite] = useState(0);
  const [planName, setPlanName] = useState("");

  // Live Assumption Sliders (Feature 5)
  const [rainfallAnomalyPct, setRainfallAnomalyPct] = useState(0);
  const [desiltRateInr, setDesiltRateInr] = useState(185);
  const [rechargeCoeffMult, setRechargeCoeffMult] = useState(1.0);
  const [sliderActive, setSliderActive] = useState(false);

  const [result, setResult] = useState<OptimizeResult | null>(null);
  const [savedPlans, setSavedPlans] = useState<SavedPlanSummary[]>([]);
  const [activeSavedPlanId, setActiveSavedPlanId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDistrictsAndPlans = useCallback(async () => {
    try {
      const [wbRes, plansRes] = await Promise.all([
        fetch("/api/waterbodies?pageSize=1", { cache: "no-store" }),
        fetch("/api/plans", { cache: "no-store" }),
      ]);
      if (wbRes.ok) {
        const wb = (await wbRes.json()) as { districts: DistrictOption[] };
        const list = wb.districts ?? [];
        setDistricts(list);
        if (list[0] && !districtId) {
          setDistrictId(list[0].id);
        }
      }
      if (plansRes.ok) {
        const p = (await plansRes.json()) as { plans: SavedPlanSummary[] };
        setSavedPlans(p.plans ?? []);
      }
    } catch {
      // non-fatal
    }
  }, [districtId]);

  useEffect(() => {
    void loadDistrictsAndPlans();
  }, [loadDistrictsAndPlans]);

  const runOptimize = useCallback(
    async (saveFlag: boolean) => {
      if (!districtId) return;
      if (saveFlag) setSaving(true);
      else setRunning(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/plans/optimize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            districtId,
            budgetInr,
            minComposite,
            objective: "MAX_RECHARGE",
            save: saveFlag,
            ...(planName.trim() ? { name: planName.trim() } : {}),
          }),
        });
        const json = (await res.json()) as OptimizeResult & { error?: { message?: string } };
        if (!res.ok) {
          if (res.status === 401) {
            setErrorMsg("Sign in as Govt Planner, CSR Funder, or Admin to run & save optimization portfolios.");
          } else {
            setErrorMsg(json.error?.message ?? "Optimization failed.");
          }
          return;
        }
        setResult(json);
        if (json.plan?.id) {
          setActiveSavedPlanId(json.plan.id);
          await loadDistrictsAndPlans();
        }
      } catch {
        setErrorMsg("Network error running budget optimization.");
      } finally {
        setRunning(false);
        setSaving(false);
      }
    },
    [budgetInr, districtId, loadDistrictsAndPlans, minComposite, planName]
  );

  useEffect(() => {
    if (!districtId) return;
    const t = setTimeout(() => {
      if (sliderActive) {
        void (async () => {
          setRunning(true);
          try {
            const res = await fetch("/api/plans/simulate-scores", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                districtId,
                rainfallMultiplierPct: rainfallAnomalyPct,
                desiltCostPerM3: desiltRateInr,
                rechargeCoeffMultiplier: rechargeCoeffMult,
                budgetInr,
              }),
            });
            if (res.ok) {
              const sim = (await res.json()) as {
                optimizer: OptimizeResult;
                scored: unknown[];
              };
              setResult({
                ...sim.optimizer,
                district: districts.find((d) => d.id === districtId) ?? {
                  id: districtId,
                  name: "Selected District",
                  state: "",
                },
                eligibleCount: sim.scored.length,
                ineligibleCount: 0,
                budgetInr,
              });
            }
          } finally {
            setRunning(false);
          }
        })();
      } else {
        void runOptimize(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [
    districtId,
    budgetInr,
    minComposite,
    rainfallAnomalyPct,
    desiltRateInr,
    rechargeCoeffMult,
    sliderActive,
    districts,
    runOptimize,
  ]);

  return (
    <div className="space-y-8 min-w-0">
      <div className="min-w-0">
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
          03 // 0/1 KNAPSACK BUDGET OPTIMIZER
        </span>
        <h1 className="font-display text-5xl sm:text-6xl uppercase leading-none mt-1">
          Restoration Portfolio Pipeline
        </h1>
        <p className="text-sm text-inkMuted mt-2 max-w-2xl">
          Maximise total annual groundwater recharge (m3/yr) within a district capital constraint
          using deterministic 0/1 knapsack dynamic programming and export DPR packages.
        </p>
      </div>

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => void runOptimize(false)} /> : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Config Panel */}
        <GlassCard variant="dark" className="lg:col-span-4 space-y-5 min-w-0 w-full">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-rechargeLime shrink-0" />
            Portfolio Constraints
          </h2>

          <div>
            <label htmlFor="p-district" className="block font-mono text-xs text-inkMuted mb-1">
              Target District
            </label>
            <select
              id="p-district"
              value={districtId}
              onChange={(e) => setDistrictId(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm text-inkLight"
            >
              {districts.length === 0 ? <option value="">No districts ingested yet</option> : null}
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}, {d.state}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="p-budget-num" className="font-mono text-xs text-inkMuted">
                Budget Cap (INR)
              </label>
              <span className="font-mono text-xs text-rechargeLime tabular-metrics">
                {formatCompactInr(budgetInr)}
              </span>
            </div>
            <input
              id="p-budget-num"
              type="number"
              min={100000}
              max={1_000_000_000}
              step={100000}
              value={budgetInr}
              onChange={(e) => setBudgetInr(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-sm mb-2"
            />
            <input
              aria-label="Budget slider"
              type="range"
              min={100000}
              max={50_000_000}
              step={100000}
              value={Math.min(50_000_000, budgetInr)}
              onChange={(e) => setBudgetInr(Number(e.target.value))}
              className="w-full accent-rechargeLime"
            />
          </div>

          <div>
            <label htmlFor="p-min-score" className="block font-mono text-xs text-inkMuted mb-1">
              Min Composite Score Filter (0-100)
            </label>
            <input
              id="p-min-score"
              type="number"
              min={0}
              max={100}
              value={minComposite}
              onChange={(e) => setMinComposite(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-sm"
            />
          </div>

          <div>
            <label htmlFor="p-name" className="block font-mono text-xs text-inkMuted mb-1">
              Plan Name (for saving / DPR)
            </label>
            <input
              id="p-name"
              placeholder="e.g., Alwar Monsoon DPR FY26"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm"
            />
          </div>

          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-amber">
                ASSUMPTION (SLIDER)
              </span>
              {sliderActive ? (
                <button
                  type="button"
                  onClick={() => {
                    setRainfallAnomalyPct(0);
                    setDesiltRateInr(185);
                    setRechargeCoeffMult(1.0);
                    setSliderActive(false);
                  }}
                  className="font-mono text-[10px] text-cyanEnergy hover:underline"
                >
                  Reset to DB Baseline
                </button>
              ) : null}
            </div>
            <div>
              <div className="flex justify-between font-mono text-[11px] text-inkMuted">
                <label htmlFor="p-rain-slider">Rainfall Anomaly</label>
                <span className="text-cyanEnergy">
                  {rainfallAnomalyPct >= 0 ? `+${rainfallAnomalyPct}%` : `${rainfallAnomalyPct}%`}
                </span>
              </div>
              <input
                id="p-rain-slider"
                type="range"
                min={-40}
                max={40}
                step={5}
                value={rainfallAnomalyPct}
                onChange={(e) => {
                  setSliderActive(true);
                  setRainfallAnomalyPct(Number(e.target.value));
                }}
                className="w-full accent-cyanEnergy"
              />
            </div>
            <div>
              <div className="flex justify-between font-mono text-[11px] text-inkMuted">
                <label htmlFor="p-desilt-slider">Desilt Cost / m3</label>
                <span className="text-rechargeLime">₹{desiltRateInr}</span>
              </div>
              <input
                id="p-desilt-slider"
                type="range"
                min={100}
                max={400}
                step={15}
                value={desiltRateInr}
                onChange={(e) => {
                  setSliderActive(true);
                  setDesiltRateInr(Number(e.target.value));
                }}
                className="w-full accent-rechargeLime"
              />
            </div>
            <div>
              <div className="flex justify-between font-mono text-[11px] text-inkMuted">
                <label htmlFor="p-coeff-slider">Recharge Multiplier</label>
                <span className="text-aqua">{rechargeCoeffMult.toFixed(2)}x</span>
              </div>
              <input
                id="p-coeff-slider"
                type="range"
                min={0.5}
                max={1.5}
                step={0.05}
                value={rechargeCoeffMult}
                onChange={(e) => {
                  setSliderActive(true);
                  setRechargeCoeffMult(Number(e.target.value));
                }}
                className="w-full accent-aqua"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={running || !districtId}
              onClick={() => void runOptimize(false)}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-control border border-cyanEnergy/45 bg-panel px-4 text-xs font-mono uppercase text-cyanEnergy disabled:opacity-50"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              Optimize
            </button>
            <button
              type="button"
              disabled={saving || !districtId || (result?.selected.length ?? 0) === 0}
              onClick={() => void runOptimize(true)}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase px-4 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Plan
            </button>
          </div>
        </GlassCard>

        {/* Right Result Area (strict min-w-0 & full wrapping) */}
        <div className="lg:col-span-8 space-y-6 min-w-0 w-full">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiTile
              label="Sites Selected"
              value={result ? String(result.selected.length) : "0"}
              sublabel={
                result ? `${result.eligibleCount} eligible / ${result.ineligibleCount} incomplete` : "—"
              }
            />
            <KpiTile
              label="Allocated Capex"
              value={result ? formatCompactInr(result.totalCostInr) : "—"}
              sublabel={result ? `Unspent: ${formatCompactInr(result.unspentBudgetInr)}` : "—"}
            />
            <KpiTile
              label="Expected Recharge"
              value={result ? `${formatNumber(result.expectedRechargeM3Yr)}` : "—"}
              sublabel="m3 / year"
            />
            <KpiTile
              label="Weighted Cost / m3"
              value={
                result && result.weightedCostPerM3Inr > 0
                  ? `₹${result.weightedCostPerM3Inr.toFixed(2)}`
                  : "—"
              }
              sublabel={result?.algorithmVersion ?? "KNAPSACK_DP_V1"}
            />
          </div>

          {activeSavedPlanId ? (
            <div className="glass-dark rounded-card p-4 flex flex-wrap items-center justify-between gap-3 border border-rechargeLime/40">
              <span className="font-mono text-xs text-rechargeLime break-words">
                Plan saved ({activeSavedPlanId}). Export official DPR artifacts:
              </span>
              <div className="flex flex-wrap gap-2">
                {(["csv", "geojson", "pdf"] as const).map((fmt) => (
                  <a
                    key={fmt}
                    href={`/api/plans/${activeSavedPlanId}/export?format=${fmt}`}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-control bg-panel border border-white/15 px-3 font-mono text-xs uppercase text-inkLight hover:border-cyanEnergy"
                  >
                    <Download className="w-3.5 h-3.5 text-cyanEnergy" />
                    {fmt}
                  </a>
                ))}
              </div>
            </div>
          ) : null}

          <GlassCard variant="dark" className="space-y-4 min-w-0 overflow-hidden">
            <h2 className="text-lg font-semibold">Ranked Optimal Selection</h2>
            {!result || result.selected.length === 0 ? (
              <EmptyState
                title={
                  districts.length === 0
                    ? "No districts ingested yet"
                    : "No eligible scored structures fit this budget"
                }
                description={
                  districts.length === 0
                    ? "Run a real district detection scan first to ingest OpenStreetMap structures and enrich climate, soil, and terrain layers."
                    : "Ensure sites in the selected district have completed field survey measurements (siltation, encroachment, condition, dependency) and increase the budget cap if needed."
                }
                action={
                  <Link
                    href="/detection"
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs px-4 py-2"
                  >
                    Scan District in /detection <ArrowUpRight className="w-4 h-4" />
                  </Link>
                }
              />
            ) : (
              <div className="overflow-x-auto w-full">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 font-mono text-inkMuted uppercase">
                    <tr>
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-4">Structure</th>
                      <th className="py-2 pr-4 text-right">Score</th>
                      <th className="py-2 pr-4 text-right">Est. Cost</th>
                      <th className="py-2 pr-4 text-right">Recharge (m3/yr)</th>
                      <th className="py-2 text-right">INR / m3</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {result.selected.map((row) => (
                      <tr key={row.waterBodyId} className="hover:bg-white/5">
                        <td className="py-2.5 pr-3 font-mono text-rechargeLime">{row.rank}</td>
                        <td className="py-2.5 pr-4 font-semibold break-words">
                          <Link
                            href={`/waterbody/${row.waterBodyId}`}
                            prefetch={false}
                            className="hover:text-cyanEnergy"
                          >
                            {row.name}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-metrics">
                          {row.compositeScore.toFixed(1)}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-metrics">
                          {formatInr(row.costInr)}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-metrics text-aqua">
                          {formatNumber(row.rechargeM3Yr)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-metrics">
                          ₹{row.costPerM3Inr.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>

          {savedPlans.length > 0 ? (
            <GlassCard variant="dark" className="space-y-3 min-w-0">
              <h2 className="text-lg font-semibold">Saved Restoration Plans</h2>
              <div className="space-y-2">
                {savedPlans.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-control bg-abyss/60 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-3 text-xs min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-inkLight break-words">{p.name}</p>
                      <p className="font-mono text-inkMuted break-words">
                        {p.district.name}, {p.district.state} • {p._count.items} sites •{" "}
                        {formatCompactInr(p.totalCostInr)} • {formatNumber(p.expectedRechargeM3Yr)}{" "}
                        m3/yr
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      {(["csv", "geojson", "pdf"] as const).map((fmt) => (
                        <a
                          key={fmt}
                          href={`/api/plans/${p.id}/export?format=${fmt}`}
                          className="rounded-control border border-white/15 px-2.5 py-1 font-mono uppercase text-[11px] hover:border-cyanEnergy"
                        >
                          {fmt}
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function PipelinePage() {
  return (
    <Suspense fallback={<div className="font-mono text-xs text-inkMuted">Loading optimizer...</div>}>
      <PipelinePageInner />
    </Suspense>
  );
}
