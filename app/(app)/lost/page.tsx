"use client";

import { AlertTriangle, Loader2, Radar } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BeforeAfterSlider } from "@/components/data/BeforeAfterSlider";
import { GlassCard } from "@/components/glass/GlassCard";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { formatNumber } from "@/lib/utils";

interface LostSiteRow {
  id: string;
  name: string;
  type: string;
  districtName: string;
  state: string;
  areaM2: number;
  status: string;
  jrcHistoricalOccurrencePct: number | null;
  jrcSeasonality: number | null;
  lastNdwi: number | null;
  lastWaterSpreadM2: number | null;
  lastSentinelSceneId: string | null;
  lastSentinelDate: string | null;
  lostCandidate: boolean;
}

export default function LostFinderPage() {
  const [sites, setSites] = useState<LostSiteRow[]>([]);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSites = useCallback(async () => {
    try {
      const res = await fetch("/api/lost", { cache: "no-store" });
      if (res.ok) {
        const j = (await res.json()) as { sites: LostSiteRow[] };
        setSites(j.sites ?? []);
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    void loadSites();
  }, [loadSites]);

  async function runJrcCheck(waterBodyId: string) {
    setScanningId(waterBodyId);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/lost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waterBodyId }),
      });
      const j = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setErrorMsg(j.error?.message ?? "JRC GSW COG lookup failed.");
        return;
      }
      await loadSites();
    } finally {
      setScanningId(null);
    }
  }

  return (
    <div className="space-y-8 min-w-0">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
          08 // JRC GLOBAL SURFACE WATER VS SENTINEL-2 L2A
        </span>
        <h1 className="font-display text-5xl uppercase leading-none mt-1">
          Lost Water Body Finder
        </h1>
        <p className="text-sm text-inkMuted mt-2 max-w-2xl">
          Compares historical JRC surface water occurrence against recent Sentinel-2 L2A NDWI &
          water-spread COGs to identify dried or encroached traditional structures.
        </p>
      </div>

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => setErrorMsg(null)} /> : null}

      <GlassCard variant="dark" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Historical JRC Occurrence vs Current Sentinel-2 Spread</h2>
          <span className="font-mono text-xs text-amber">
            FLAG THRESHOLD: JRC OCCURRENCE ≥ 35% & NDWI &lt; 0
          </span>
        </div>
        <BeforeAfterSlider
          beforeLabel="Dry Cracked Basin Reference"
          afterLabel="Flooded Storage Tank Reference"
          beforeSrc="/media/drought-earth.jpg"
          afterSrc="/media/restored-tank.jpg"
          beforeAlt="Cracked dried mudflat reservoir bed under drought stress"
          afterAlt="Full surface water impoundment at Man Sagar Lake, Jaipur"
          caption="ILLUSTRATIVE REFERENCE COMPARISON: Independent field photographs contrast a drought-desiccated basin with an impounded heritage reservoir. Individual site loss is quantified mathematically via JRC GSW occurrence minus Sentinel-2 NDWI in the table below."
        />
      </GlassCard>

      <GlassCard variant="dark" className="space-y-4">
        <h2 className="text-lg font-semibold">Water Body Change Detection Registry</h2>
        {sites.length === 0 ? (
          <EmptyState
            title="No structures ingested yet"
            description="Ingest district water bodies in /detection first, then run JRC GSW COG checks."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 font-mono text-inkMuted uppercase">
                <tr>
                  <th className="py-2 pr-4">Structure</th>
                  <th className="py-2 pr-4">District</th>
                  <th className="py-2 pr-4 text-right">JRC Occurrence</th>
                  <th className="py-2 pr-4 text-right">Sentinel NDWI</th>
                  <th className="py-2 pr-4 text-right">Spread (m2)</th>
                  <th className="py-2 pr-4">Assessment</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {sites.map((s) => (
                  <tr key={s.id} className="hover:bg-white/5">
                    <td className="py-2.5 pr-4 font-semibold">
                      <Link href={`/waterbody/${s.id}`} prefetch={false} className="hover:text-cyanEnergy">
                        {s.name}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-4 text-inkMuted">
                      {s.districtName}, {s.state}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-metrics">
                      {s.jrcHistoricalOccurrencePct !== null
                        ? `${s.jrcHistoricalOccurrencePct.toFixed(1)}%`
                        : "MISSING (Run JRC)"}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-metrics">
                      {s.lastNdwi !== null ? s.lastNdwi.toFixed(4) : "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-metrics">
                      {s.lastWaterSpreadM2 !== null ? formatNumber(s.lastWaterSpreadM2, 1) : "—"}
                    </td>
                    <td className="py-2.5 pr-4 font-mono">
                      {s.lostCandidate ? (
                        <span className="inline-flex items-center gap-1 text-amber">
                          <AlertTriangle className="w-3.5 h-3.5" /> LOST_CANDIDATE
                        </span>
                      ) : (
                        <span className="text-aqua">{s.status}</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        disabled={scanningId === s.id}
                        onClick={() => void runJrcCheck(s.id)}
                        className="rounded-control border border-cyanEnergy/45 px-3 py-1 font-mono text-[11px] text-cyanEnergy hover:bg-panel disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        {scanningId === s.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Radar className="w-3 h-3" />
                        )}
                        Fetch JRC COG
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
