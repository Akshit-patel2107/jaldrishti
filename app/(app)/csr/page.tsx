"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import { EmptyState } from "@/components/states/EmptyState";
import { formatCompactInr } from "@/lib/utils";

interface CsrPayload {
  projects: Array<{
    id: string;
    stage: string;
    allocatedBudgetInr: number;
    spentBudgetInr: number;
    progressPct: number;
    waterBody: {
      id: string;
      name: string;
      type: string;
      state: string;
      district: { name: string };
    };
  }>;
  certificates: Array<{
    certificateNo: string;
    sha256: string;
    issuedAt: string;
    waterBody: { name: string; state: string };
  }>;
}

export default function CsrPage() {
  const [data, setData] = useState<CsrPayload | null>(null);

  useEffect(() => {
    void fetch("/api/impact", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: CsrPayload | null) => {
        if (d) setData(d);
      })
      .catch(() => undefined);
  }, []);

  return (
    <div className="space-y-8 min-w-0">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
          13 // CSR ATTRIBUTION LEDGER
        </span>
        <h1 className="font-display text-5xl uppercase leading-none mt-1">
          CSR Funder Attribution & Evidence
        </h1>
      </div>

      <GlassCard variant="dark" className="space-y-4">
        <h2 className="text-lg font-semibold">Funded & Tracked Restoration Works</h2>
        {!data || data.projects.length === 0 ? (
          <EmptyState
            title="No CSR-attributed works recorded yet"
            description="Assign restoration budgets in /pipeline and track execution milestones in /lifecycle."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.projects.map((p) => (
              <Link
                key={p.id}
                href={`/waterbody/${p.waterBody.id}`}
                className="rounded-control bg-abyss/70 border border-white/10 p-4 hover:border-cyanEnergy space-y-2"
              >
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-rechargeLime">{p.stage}</span>
                  <span>{p.progressPct}% complete</span>
                </div>
                <p className="text-base font-semibold">{p.waterBody.name}</p>
                <p className="font-mono text-xs text-inkMuted">
                  {p.waterBody.district.name}, {p.waterBody.state} • Budget{" "}
                  {formatCompactInr(p.allocatedBudgetInr)}
                </p>
              </Link>
            ))}
          </div>
        )}
      </GlassCard>

      <GlassCard variant="dark" className="space-y-3">
        <h2 className="text-lg font-semibold">Verifiable MRV Certificates</h2>
        {!data || data.certificates.length === 0 ? (
          <p className="font-mono text-xs text-inkMuted">No MRV certificates issued yet.</p>
        ) : (
          <div className="space-y-2 font-mono text-xs">
            {data.certificates.map((c) => (
              <Link
                key={c.sha256}
                href={`/verify/${c.sha256}`}
                className="flex flex-wrap justify-between gap-2 rounded-control bg-abyss/70 border border-white/10 p-3 hover:border-rechargeLime"
              >
                <span className="text-rechargeLime font-semibold">{c.certificateNo}</span>
                <span className="text-inkLight">{c.waterBody.name}</span>
                <span className="text-cyanEnergy">Verify SHA-256 →</span>
              </Link>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
