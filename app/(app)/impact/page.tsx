"use client";

import { BarChart3 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { KpiTile } from "@/components/data/KpiTile";
import { GlassCard } from "@/components/glass/GlassCard";
import { formatCompactInr, formatNumber } from "@/lib/utils";

interface ImpactPayload {
  summary: {
    totalSites: number;
    restoredOrMonitoring: number;
    totalRechargeNormalM3Yr: number;
    totalCostInr: number;
    avgCostPerM3Inr: number | null;
    estimatedPopulationServed: number;
    estimatedAgriHaSupported: number;
  } | null;
  scenarios: Array<{
    label: string;
    tag: string;
    rechargeM3Yr: number;
    costPerM3Inr: number | null;
  }>;
  certificates: Array<{
    certificateNo: string;
    sha256: string;
    issuedAt: string;
    waterBody: { name: string; state: string };
  }>;
}

export default function ImpactPage() {
  const [data, setData] = useState<ImpactPayload | null>(null);

  useEffect(() => {
    void fetch("/api/impact", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ImpactPayload | null) => {
        if (d) setData(d);
      })
      .catch(() => undefined);
  }, []);

  const s = data?.summary;

  return (
    <div className="space-y-8 min-w-0">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
          12 // IMPACT INTELLIGENCE ENGINE
        </span>
        <h1 className="font-display text-5xl uppercase leading-none mt-1">
          Hydrological & Socio-Economic Impact
        </h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <KpiTile
          label="Restored / Monitoring"
          value={s ? formatNumber(s.restoredOrMonitoring) : "0"}
          sublabel={`${s ? formatNumber(s.totalSites) : 0} total mapped`}
        />
        <KpiTile
          label="Normal Recharge"
          value={s ? `${formatNumber(s.totalRechargeNormalM3Yr)} m3` : "0 m3"}
          sublabel="Annual aquifer contribution"
        />
        <KpiTile
          label="Est. Population Served"
          value={s ? formatNumber(s.estimatedPopulationServed) : "0"}
          sublabel="Modeled at 55 LPCD JJM norm"
        />
        <KpiTile
          label="Est. Agri Command"
          value={s ? `${formatNumber(s.estimatedAgriHaSupported)} ha` : "0 ha"}
          sublabel={s ? `Capex ${formatCompactInr(s.totalCostInr)}` : "—"}
        />
      </div>

      <GlassCard variant="dark" className="space-y-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-rechargeLime" /> Monsoon Scenario Sensitivity
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(data?.scenarios ?? []).map((sc) => (
            <div key={sc.label} className="rounded-control bg-abyss/70 border border-white/10 p-4 space-y-1">
              <span className="font-mono text-[10px] text-amber uppercase">{sc.tag}</span>
              <p className="text-sm font-semibold text-inkLight">{sc.label}</p>
              <p className="font-mono text-lg text-rechargeLime tabular-metrics">
                {formatNumber(sc.rechargeM3Yr)} m3/yr
              </p>
              <p className="font-mono text-xs text-cyanEnergy">
                {sc.costPerM3Inr !== null ? `₹${sc.costPerM3Inr.toFixed(2)} / m3` : "—"}
              </p>
            </div>
          ))}
        </div>
      </GlassCard>

      <div className="flex gap-3">
        <Link href="/csr" className="min-h-[44px] inline-flex items-center rounded-control bg-rechargeLime text-darkText font-semibold text-xs px-5">
          CSR Attribution View
        </Link>
        <Link href="/portal" className="min-h-[44px] inline-flex items-center rounded-control border border-white/20 font-mono text-xs px-5">
          Public Transparency Portal
        </Link>
      </div>
    </div>
  );
}
