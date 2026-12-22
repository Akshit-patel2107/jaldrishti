"use client";

import { Hammer, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { formatCompactInr } from "@/lib/utils";

interface LifecycleProject {
  id: string;
  waterBodyId: string;
  stage: string;
  contractorName: string | null;
  allocatedBudgetInr: number;
  spentBudgetInr: number;
  progressPct: number;
  waterBody: {
    id: string;
    name: string;
    type: string;
    state: string;
    district: { name: string };
    groundwaterObservations: Array<{
      id: string;
      wellId: string;
      observedAt: string;
      depthM: number;
      source: string;
    }>;
  };
}

export default function LifecyclePage() {
  const [projects, setProjects] = useState<LifecycleProject[]>([]);
  const [sites, setSites] = useState<Array<{ id: string; name: string }>>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [waterBodyId, setWaterBodyId] = useState("");
  const [stage, setStage] = useState("IN_PROGRESS");
  const [contractorName, setContractorName] = useState("");
  const [allocatedBudgetInr, setAllocatedBudgetInr] = useState("850000");
  const [progressPct, setProgressPct] = useState("45");

  const loadData = useCallback(async () => {
    try {
      const [lRes, wRes] = await Promise.all([
        fetch("/api/lifecycle", { cache: "no-store" }),
        fetch("/api/waterbodies?pageSize=50", { cache: "no-store" }),
      ]);
      if (lRes.ok) {
        const j = (await lRes.json()) as { projects: LifecycleProject[] };
        setProjects(j.projects ?? []);
      }
      if (wRes.ok) {
        const w = (await wRes.json()) as { items: Array<{ id: string; name: string }> };
        setSites(w.items ?? []);
        if (!waterBodyId && w.items?.[0]) setWaterBodyId(w.items[0].id);
      }
    } catch {
      // non-fatal
    }
  }, [waterBodyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/lifecycle", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          waterBodyId,
          stage,
          contractorName: contractorName || null,
          allocatedBudgetInr: Number(allocatedBudgetInr),
          progressPct: Number(progressPct),
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setErrorMsg(j.error?.message ?? "Sign in as Official/Admin to update restoration lifecycle.");
        return;
      }
      setStatusMsg(`Updated lifecycle milestone to ${stage} (${progressPct}%).`);
      await loadData();
    } catch {
      setErrorMsg("Network error saving lifecycle stage.");
    }
  }

  return (
    <div className="space-y-8 min-w-0">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
          10 // RESTORATION EXECUTION & WELL IMPACT
        </span>
        <h1 className="font-display text-5xl uppercase leading-none mt-1">
          Project Lifecycle & Groundwater Tracking
        </h1>
      </div>

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => setErrorMsg(null)} /> : null}
      {statusMsg ? (
        <div
          role="status"
          className="glass-dark rounded-card p-4 border border-[#398B78]/45 text-xs font-mono text-[#276B5B]"
        >
          {statusMsg}
        </div>
      ) : null}

      <GlassCard variant="dark" className="space-y-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Plus className="w-5 h-5 text-rechargeLime" /> Update Restoration Stage
        </h2>
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
          <select
            aria-label="Target water body"
            value={waterBodyId}
            onChange={(e) => setWaterBodyId(e.target.value)}
            required
            className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-xs lg:col-span-2"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Execution stage"
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-xs"
          >
            {["IDENTIFIED", "APPROVED", "FUNDED", "ASSIGNED_WORK", "IN_PROGRESS", "COMPLETED", "MAINTENANCE"].map(
              (st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              )
            )}
          </select>
          <input
            aria-label="Contractor or implementing agency"
            placeholder="Contractor / Agency"
            value={contractorName}
            onChange={(e) => setContractorName(e.target.value)}
            className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-xs"
          />
          <input
            aria-label="Allocated budget in INR"
            type="number"
            min={0}
            step={1000}
            placeholder="Budget (INR)"
            value={allocatedBudgetInr}
            onChange={(e) => setAllocatedBudgetInr(e.target.value)}
            className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
          />
          <input
            aria-label="Completion percentage"
            type="number"
            min={0}
            max={100}
            placeholder="Progress %"
            value={progressPct}
            onChange={(e) => setProgressPct(e.target.value)}
            className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
          />
          <button
            type="submit"
            className="min-h-[44px] rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase"
          >
            Save Stage
          </button>
        </form>
      </GlassCard>

      {projects.length === 0 ? (
        <EmptyState
          icon={<Hammer className="w-5 h-5" />}
          title="No active restoration work orders"
          description="Assign an ingested water body above to track contractor execution, spend, and post-monsoon groundwater well response."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {projects.map((p) => (
            <GlassCard key={p.id} variant="dark" className="space-y-3">
              <div className="flex items-center justify-between">
                <Link href={`/waterbody/${p.waterBody.id}`} className="text-base font-semibold hover:text-cyanEnergy">
                  {p.waterBody.name}
                </Link>
                <span className="rounded-full bg-panel border border-rechargeLime/40 px-2.5 py-0.5 font-mono text-[10px] text-rechargeLime">
                  {p.stage}
                </span>
              </div>
              <p className="font-mono text-xs text-inkMuted">
                {p.waterBody.district.name}, {p.waterBody.state} • Budget{" "}
                {formatCompactInr(p.allocatedBudgetInr)}
              </p>
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-xs">
                  <span>Milestone Completion</span>
                  <span className="text-aqua">{p.progressPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-rechargeLime" style={{ width: `${p.progressPct}%` }} />
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
