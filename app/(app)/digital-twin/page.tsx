"use client";

import { CloudRain, Cpu } from "lucide-react";
import { useEffect, useState } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import { formatCompactInr, formatNumber } from "@/lib/utils";

export default function DigitalTwinPage() {
  const [rainfallPct, setRainfallPct] = useState(0);
  const [desiltCost, setDesiltCost] = useState(185);
  const [rechargeCoeff, setRechargeCoeff] = useState(1.0);
  const [budgetInr, setBudgetInr] = useState(5_000_000);
  const [sim, setSim] = useState<{
    scored: Array<{
      waterBodyId: string;
      name: string;
      rechargeM3Yr: number;
      costInr: number;
      compositeScore: number;
    }>;
    optimizer: {
      expectedRechargeM3Yr: number;
      totalCostInr: number;
      weightedCostPerM3Inr: number;
    };
  } | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        setErrorMsg(null);
        const res = await fetch("/api/plans/simulate-scores", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rainfallMultiplierPct: rainfallPct,
            desiltCostPerM3: desiltCost,
            rechargeCoeffMultiplier: rechargeCoeff,
            budgetInr,
          }),
        });
        if (res.ok) {
          setSim((await res.json()) as typeof sim);
        } else {
          setErrorMsg(`Simulation endpoint returned HTTP ${res.status}.`);
        }
      } catch {
        setErrorMsg("Unable to reach climate simulation endpoint.");
      }
    }, 250);
    return () => clearTimeout(t);
  }, [rainfallPct, desiltCost, rechargeCoeff, budgetInr]);

  const totalRecharge = sim?.optimizer.expectedRechargeM3Yr ?? 0;
  const droughtRisk =
    rainfallPct <= -20 ? "HIGH DROUGHT STRESS" : rainfallPct < 0 ? "MODERATE" : "RESILIENT";

  return (
    <div className="space-y-8 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-amber">
            11 // MODEL SIMULATION (NOT OBSERVED REALITY)
          </span>
          <h1 className="font-display text-5xl uppercase leading-none mt-1">
            Climate Digital Twin
          </h1>
          <p className="text-sm text-inkMuted mt-2 max-w-2xl">
            Interactive catchment scenario simulator across rainfall anomalies, percolation
            efficiency, and desiltation unit rates.
          </p>
        </div>
        <span className="rounded-full bg-amber/15 border border-amber/40 px-4 py-1.5 font-mono text-xs text-amber">
          MODEL SIMULATION
        </span>
      </div>

      {errorMsg ? (
        <div role="alert" className="glass-dark rounded-card p-4 border border-critical/50 font-mono text-xs text-critical">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <GlassCard variant="dark" className="lg:col-span-5 space-y-5">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Cpu className="w-5 h-5 text-cyanEnergy" /> Scenario Controls
          </h2>

          <div>
            <div className="flex justify-between font-mono text-xs mb-1">
              <label htmlFor="dt-rain">Rainfall Anomaly</label>
              <span className="text-cyanEnergy">{rainfallPct >= 0 ? `+${rainfallPct}%` : `${rainfallPct}%`}</span>
            </div>
            <input
              id="dt-rain"
              type="range"
              min={-50}
              max={50}
              step={5}
              value={rainfallPct}
              onChange={(e) => setRainfallPct(Number(e.target.value))}
              className="w-full accent-cyanEnergy"
            />
          </div>

          <div>
            <div className="flex justify-between font-mono text-xs mb-1">
              <label htmlFor="dt-coeff">Recharge / Infiltration Multiplier</label>
              <span className="text-rechargeLime">{rechargeCoeff.toFixed(2)}x</span>
            </div>
            <input
              id="dt-coeff"
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={rechargeCoeff}
              onChange={(e) => setRechargeCoeff(Number(e.target.value))}
              className="w-full accent-rechargeLime"
            />
          </div>

          <div>
            <div className="flex justify-between font-mono text-xs mb-1">
              <label htmlFor="dt-desilt">Desiltation Rate (INR/m3)</label>
              <span className="text-aqua">₹{desiltCost}</span>
            </div>
            <input
              id="dt-desilt"
              type="range"
              min={100}
              max={400}
              step={15}
              value={desiltCost}
              onChange={(e) => setDesiltCost(Number(e.target.value))}
              className="w-full accent-aqua"
            />
          </div>

          <div>
            <div className="flex justify-between font-mono text-xs mb-1">
              <label htmlFor="dt-budget">Portfolio Cap (INR)</label>
              <span>{formatCompactInr(budgetInr)}</span>
            </div>
            <input
              id="dt-budget"
              type="range"
              min={500_000}
              max={50_000_000}
              step={500_000}
              value={budgetInr}
              onChange={(e) => setBudgetInr(Number(e.target.value))}
              className="w-full accent-rechargeLime"
            />
          </div>
        </GlassCard>

        <GlassCard variant="dark" className="lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <CloudRain className="w-5 h-5 text-aqua" /> Simulated 3 / 6 / 12-Month Outlook
            </h2>
            <span className="font-mono text-xs text-amber">{droughtRisk}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
            <div className="rounded-control bg-abyss/70 border border-white/10 p-4">
              <span className="text-[10px] text-inkMuted block">3-MONTH BUFFER</span>
              <span className="text-2xl font-semibold text-cyanEnergy tabular-metrics">
                {formatNumber(totalRecharge * 0.25)} m3
              </span>
            </div>
            <div className="rounded-control bg-abyss/70 border border-white/10 p-4">
              <span className="text-[10px] text-inkMuted block">6-MONTH MONSOON</span>
              <span className="text-2xl font-semibold text-aqua tabular-metrics">
                {formatNumber(totalRecharge * 0.72)} m3
              </span>
            </div>
            <div className="rounded-control bg-abyss/70 border border-white/10 p-4">
              <span className="text-[10px] text-inkMuted block">12-MONTH ANNUAL</span>
              <span className="text-2xl font-semibold text-rechargeLime tabular-metrics">
                {formatNumber(totalRecharge)} m3
              </span>
            </div>
          </div>

          <div className="space-y-2">
            {(sim?.scored ?? []).slice(0, 6).map((s) => (
              <div
                key={s.waterBodyId}
                className="rounded-control bg-abyss/60 border border-white/10 p-3 flex items-center justify-between text-xs font-mono"
              >
                <span className="text-inkLight truncate">{s.name}</span>
                <span className="text-rechargeLime tabular-metrics">
                  Score {s.compositeScore.toFixed(1)} • {formatNumber(s.rechargeM3Yr)} m3/yr
                </span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
