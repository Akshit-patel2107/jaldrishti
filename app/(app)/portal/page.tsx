"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import { formatCompactInr } from "@/lib/utils";

export default function PublicPortalPage() {
  const [data, setData] = useState<{
    projects: Array<{
      id: string;
      stage: string;
      allocatedBudgetInr: number;
      spentBudgetInr: number;
      progressPct: number;
      waterBody: { id: string; name: string; state: string; district: { name: string } };
    }>;
    certificates: Array<{ certificateNo: string; sha256: string; waterBody: { name: string } }>;
  } | null>(null);

  useEffect(() => {
    void fetch("/api/impact", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setData(d);
      })
      .catch(() => undefined);
  }, []);

  return (
    <div className="space-y-8 min-w-0">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
          14 // PUBLIC TRANSPARENCY PORTAL
        </span>
        <h1 className="font-display text-5xl uppercase leading-none mt-1">
          Open Public Expenditure & MRV Ledger
        </h1>
        <p className="text-sm text-inkMuted mt-2 max-w-2xl">
          Read-only citizen portal exposing project status, allocated vs spent funds, and SHA-256
          verified satellite outcome certificates.
        </p>
      </div>

      <GlassCard variant="dark" className="space-y-4">
        <h2 className="text-lg font-semibold">Public Project Registry</h2>
        {!data || data.projects.length === 0 ? (
          <p className="font-mono text-xs text-inkMuted">No active public works logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 text-inkMuted">
                <tr>
                  <th className="py-2 pr-4">Water Body</th>
                  <th className="py-2 pr-4">District</th>
                  <th className="py-2 pr-4">Stage</th>
                  <th className="py-2 pr-4 text-right">Allocated</th>
                  <th className="py-2 text-right">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.projects.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 text-cyanEnergy">
                      <Link href={`/waterbody/${p.waterBody.id}`}>{p.waterBody.name}</Link>
                    </td>
                    <td className="py-2.5 pr-4">{p.waterBody.district.name}</td>
                    <td className="py-2.5 pr-4 text-rechargeLime">{p.stage}</td>
                    <td className="py-2.5 pr-4 text-right">{formatCompactInr(p.allocatedBudgetInr)}</td>
                    <td className="py-2.5 text-right">{p.progressPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      <GlassCard variant="dark" className="space-y-3">
        <h2 className="text-lg font-semibold">Public Certificate Hash Verification</h2>
        {(data?.certificates ?? []).length === 0 ? (
          <p className="font-mono text-xs text-inkMuted">No certificates issued yet.</p>
        ) : (
          <div className="space-y-2 font-mono text-xs">
            {data?.certificates.map((c) => (
              <Link
                key={c.sha256}
                href={`/verify/${c.sha256}`}
                className="block rounded-control bg-abyss/70 border border-white/10 p-3 hover:border-cyanEnergy"
              >
                {c.certificateNo} — {c.waterBody.name} ({c.sha256.slice(0, 18)}…)
              </Link>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
