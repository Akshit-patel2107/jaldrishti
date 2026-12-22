"use client";

import { ArrowRight, GitBranch, Loader2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { formatNumber } from "@/lib/utils";

interface CascadeLinkRow {
  id: string;
  linkMethod: string;
  confidence: number;
  downstreamBenefitJson: {
    distanceKm: number;
    elevationDropM: number;
    estimatedOverflowCaptureM3Yr: number;
    floodBufferScore: number;
  };
  upstream: {
    id: string;
    name: string;
    type: string;
    elevationM: number | null;
    district: { name: string };
  };
  downstream: {
    id: string;
    name: string;
    type: string;
    elevationM: number | null;
  };
}

export default function CascadePage() {
  const [links, setLinks] = useState<CascadeLinkRow[]>([]);
  const [deriving, setDeriving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadLinks = useCallback(async () => {
    try {
      const res = await fetch("/api/cascades", { cache: "no-store" });
      if (res.ok) {
        const j = (await res.json()) as { links: CascadeLinkRow[] };
        setLinks(j.links ?? []);
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  async function deriveCascades() {
    setDeriving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/cascades", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const j = (await res.json().catch(() => ({}))) as {
        createdCount?: number;
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorMsg(j.error?.message ?? "Sign in as Official/Planner/Admin to derive DEM cascades.");
        return;
      }
      setStatusMsg(
        typeof j.createdCount === "number"
          ? `Derived and updated ${j.createdCount} upstream-downstream cascade link(s).`
          : "Hydrological cascade links refreshed."
      );
      await loadLinks();
    } catch {
      setErrorMsg("Network error deriving hydrological cascade links.");
    } finally {
      setDeriving(false);
    }
  }

  return (
    <div className="space-y-8 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
            09 // HYDROLOGICAL TANK CASCADES
          </span>
          <h1 className="font-display text-5xl uppercase leading-none mt-1">
            Cascade View & Downstream Benefit
          </h1>
          <p className="text-sm text-inkMuted mt-2 max-w-2xl">
            Links upstream and downstream structures using AWS Terrarium DEM elevation drop and
            proximity to quantify overflow capture and flood buffering.
          </p>
        </div>

        <button
          type="button"
          disabled={deriving}
          onClick={() => void deriveCascades()}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase px-5"
        >
          {deriving ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitBranch className="w-4 h-4" />}
          Derive DEM Cascades
        </button>
      </div>

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => setErrorMsg(null)} /> : null}
      {statusMsg ? (
        <div
          role="status"
          className="glass-dark rounded-card p-4 border border-[#398B78]/45 font-mono text-xs text-[#276B5B]"
        >
          {statusMsg}
        </div>
      ) : null}

      {links.length === 0 ? (
        <EmptyState
          title="No cascade chains derived yet"
          description="Click Derive DEM Cascades above after enriching district water bodies with Terrarium elevation."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {links.map((link) => (
            <GlassCard key={link.id} variant="dark" className="space-y-3">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-aqua">{link.linkMethod}</span>
                <span className="text-rechargeLime">
                  Confidence {(link.confidence * 100).toFixed(0)}%
                </span>
              </div>

              <div className="flex items-center gap-3 text-sm font-semibold">
                <Link href={`/waterbody/${link.upstream.id}`} prefetch={false} className="text-cyanEnergy hover:underline truncate">
                  {link.upstream.name} ({link.upstream.elevationM?.toFixed(0) ?? "—"}m)
                </Link>
                <ArrowRight className="w-4 h-4 text-rechargeLime shrink-0" />
                <Link href={`/waterbody/${link.downstream.id}`} prefetch={false} className="text-inkLight hover:underline truncate">
                  {link.downstream.name} ({link.downstream.elevationM?.toFixed(0) ?? "—"}m)
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-2 font-mono text-xs pt-2">
                <div className="rounded-control bg-abyss/70 p-2">
                  <span className="text-[10px] text-inkMuted block">Elev Drop / Dist</span>
                  <span>
                    -{link.downstreamBenefitJson.elevationDropM}m / {link.downstreamBenefitJson.distanceKm}km
                  </span>
                </div>
                <div className="rounded-control bg-abyss/70 p-2">
                  <span className="text-[10px] text-inkMuted block">Overflow Capture</span>
                  <span className="text-rechargeLime">
                    {formatNumber(link.downstreamBenefitJson.estimatedOverflowCaptureM3Yr)} m3/yr
                  </span>
                </div>
                <div className="rounded-control bg-abyss/70 p-2">
                  <span className="text-[10px] text-inkMuted block">Flood Buffer</span>
                  <span className="text-cyanEnergy">
                    {link.downstreamBenefitJson.floodBufferScore}/100
                  </span>
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
