"use client";

import { ArrowUpRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { formatCompactInr, formatNumber } from "@/lib/utils";
import { StepwellBlueprintSVG } from "../schematic/StepwellBlueprintSVG";

export interface TopRecommendationData {
  waterBodyId: string;
  name: string;
  type: string;
  districtName: string;
  state: string;
  areaM2: number;
  catchmentAreaM2: number | null;
  elevationM: number | null;
  rechargeM3Yr: number;
  costInr: number;
  costPerM3Inr: number;
  compositeScore: number;
}

export function HeroRecommendationCard({
  recommendation,
  mode,
}: {
  recommendation: TopRecommendationData | null;
  mode: "DETECT" | "PRIORITISE" | "VERIFY";
}) {
  if (!recommendation) {
    return (
      <div className="glass-dark rounded-panel p-6 border border-rechargeLime/30 shadow-[0_0_48px_rgba(163,230,53,0.12)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-rechargeLime">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Primary Recommendation
          </span>
          <span className="font-mono text-[11px] text-inkMuted uppercase">{mode} MODE</span>
        </div>

        <StepwellBlueprintSVG typeLabel="NO SCORED DISTRICT COHORT YET" />

        <div>
          <h2 className="text-xl font-semibold text-inkLight">Run First District Scan</h2>
          <p className="text-sm text-inkMuted mt-1">
            No scored traditional water bodies in the database yet. Resolve an Indian district via
            Nominatim, ingest real Overpass geometries, and run enrichment to compute live rankings.
          </p>
        </div>

        <Link
          href="/detection"
          className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-sm hover:bg-limeDeep transition-colors"
        >
          <span>Launch District Detection</span>
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="glass-dark rounded-panel p-6 border border-rechargeLime/35 shadow-[0_0_52px_rgba(163,230,53,0.14)] space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-rechargeLime">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          Top Ranked Target
        </span>
        <span className="font-mono text-xs tabular-metrics text-aqua">
          SCORE {recommendation.compositeScore.toFixed(1)} / 100
        </span>
      </div>

      <StepwellBlueprintSVG
        areaM2={recommendation.areaM2}
        catchmentAreaM2={recommendation.catchmentAreaM2}
        elevationM={recommendation.elevationM}
        typeLabel={recommendation.type}
      />

      <div>
        <h2 className="text-xl font-semibold text-inkLight line-clamp-1">{recommendation.name}</h2>
        <p className="font-mono text-xs text-inkMuted mt-0.5">
          {recommendation.districtName}, {recommendation.state}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-1">
        <div className="rounded-control bg-abyss/70 border border-white/10 p-2.5">
          <p className="font-mono text-[10px] text-inkMuted uppercase">Recharge</p>
          <p className="font-mono text-sm font-semibold text-rechargeLime tabular-metrics">
            {formatNumber(recommendation.rechargeM3Yr)} m3/yr
          </p>
        </div>
        <div className="rounded-control bg-abyss/70 border border-white/10 p-2.5">
          <p className="font-mono text-[10px] text-inkMuted uppercase">Est. Cost</p>
          <p className="font-mono text-sm font-semibold text-inkLight tabular-metrics">
            {formatCompactInr(recommendation.costInr)}
          </p>
        </div>
        <div className="rounded-control bg-abyss/70 border border-white/10 p-2.5">
          <p className="font-mono text-[10px] text-inkMuted uppercase">Unit Impact</p>
          <p className="font-mono text-sm font-semibold text-cyanEnergy tabular-metrics">
            ₹{recommendation.costPerM3Inr.toFixed(1)}/m3
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <Link
          href={`/waterbody/${recommendation.waterBodyId}`}
          className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-control border border-white/20 bg-panel/70 text-inkLight text-xs font-mono uppercase tracking-wider hover:border-cyanEnergy transition-colors"
        >
          Site Dossier
        </Link>
        <Link
          href="/pipeline"
          className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase tracking-wider hover:bg-limeDeep transition-colors"
        >
          Open Pipeline
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
