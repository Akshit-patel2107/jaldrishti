"use client";

import { ArrowUpRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { formatCompactInr, formatNumber } from "@/lib/utils";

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

function getHeroPhotoForType(type?: string): string {
  if (type === "BAOLI" || type === "KUND") return "/media/stepwell-baoli.jpg";
  if (type === "TANK" || type === "RESERVOIR" || type === "ERI" || type === "AHAR") {
    return "/media/restored-tank.jpg";
  }
  return "/media/stepwell-baoli.jpg";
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

        <div className="relative h-44 w-full rounded-control overflow-hidden border border-white/15">
          <img
            src="/media/stepwell-baoli.jpg"
            alt="Traditional Indian stepwell structure"
            className="w-full h-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(4,21,27,0.15) 0%, rgba(4,21,27,0.88) 100%)",
            }}
          />
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between font-mono text-[11px] text-aqua">
            <span>TRADITIONAL STRUCTURE TARGET</span>
            <span>POSTGIS READY</span>
          </div>
        </div>

        <div>
          <h2 className="text-xl font-semibold text-inkLight">Run First District Scan</h2>
          <p className="text-sm text-inkMuted mt-1 leading-relaxed">
            No scored traditional water bodies in this view yet. Resolve an Indian district via
            Nominatim, ingest real Overpass geometries, and run multi-source enrichment.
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

      <div className="relative h-44 w-full rounded-control overflow-hidden border border-white/15">
        <img
          src={getHeroPhotoForType(recommendation.type)}
          alt={recommendation.name}
          className="w-full h-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(4,21,27,0.15) 0%, rgba(4,21,27,0.88) 100%)",
          }}
        />
        <div className="absolute top-3 left-3 rounded-full bg-abyss/80 border border-white/15 px-2.5 py-0.5 font-mono text-[10px] text-rechargeLime uppercase">
          {recommendation.type}
        </div>
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between font-mono text-[11px] text-inkLight tabular-metrics">
          <span>
            {recommendation.catchmentAreaM2
              ? `Catchment ${(recommendation.catchmentAreaM2 / 10000).toFixed(1)} ha`
              : `Area ${Math.round(recommendation.areaM2).toLocaleString("en-IN")} m2`}
          </span>
          <span>
            {recommendation.elevationM !== null ? `${recommendation.elevationM.toFixed(0)}m ASL` : ""}
          </span>
        </div>
      </div>

      <div className="min-w-0">
        <h2 className="text-xl font-semibold text-inkLight truncate">{recommendation.name}</h2>
        <p className="font-mono text-xs text-inkMuted mt-0.5 truncate">
          {recommendation.districtName}, {recommendation.state}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-1">
        <div className="rounded-control bg-abyss/70 border border-white/10 p-2.5 min-w-0">
          <p className="font-mono text-[10px] text-inkMuted uppercase">Recharge</p>
          <p className="font-mono text-sm font-semibold text-rechargeLime tabular-metrics truncate">
            {formatNumber(recommendation.rechargeM3Yr)} m3/yr
          </p>
        </div>
        <div className="rounded-control bg-abyss/70 border border-white/10 p-2.5 min-w-0">
          <p className="font-mono text-[10px] text-inkMuted uppercase">Est. Cost</p>
          <p className="font-mono text-sm font-semibold text-inkLight tabular-metrics truncate">
            {formatCompactInr(recommendation.costInr)}
          </p>
        </div>
        <div className="rounded-control bg-abyss/70 border border-white/10 p-2.5 min-w-0">
          <p className="font-mono text-[10px] text-inkMuted uppercase">Unit Impact</p>
          <p className="font-mono text-sm font-semibold text-cyanEnergy tabular-metrics truncate">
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
