"use client";

import { ArrowRight, Compass, Layers, Radio } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatNumber } from "@/lib/utils";
import { CircularGauge } from "../data/CircularGauge";
import { TelemetryChip } from "../glass/TelemetryChip";
import { HeroRecommendationCard, type TopRecommendationData } from "./HeroRecommendationCard";
import { WaterCausticsCanvas } from "./WaterCausticsCanvas";

export interface OverviewAggregates {
  totalStructures: number;
  enrichedCount: number;
  validatedCount: number;
  scoredCount: number;
  totalRechargeM3Yr: number;
  totalCostInr: number;
  avgCostPerM3Inr: number | null;
  avgCompositeScore: number | null;
  lastExternalSyncAt: string | null;
  lastExternalProvider: string | null;
}

const SLIDE_MODES = [
  {
    index: "01",
    mode: "DETECT" as const,
    eyebrow: "01 // GEOSPATIAL STRUCTURE DISCOVERY",
    copy: "India is losing its ancient water infrastructure before anyone has mapped it — JALDRISHTI ingests real baolis, tanks, kunds, eris, and ponds from OpenStreetMap and fuses NASA POWER rainfall, SoilGrids texture, and AWS Terrarium D8 catchments.",
  },
  {
    index: "02",
    mode: "PRIORITISE" as const,
    eyebrow: "02 // HYDROLOGICAL & BUDGET OPTIMISATION",
    copy: "Every eligible structure is scored transparently using SCS Curve Number runoff, HSG infiltration factors, cited CPWD/MGNREGA unit rates, and an exact 0/1 knapsack DP optimizer maximising m3/yr recharge per rupee.",
  },
  {
    index: "03",
    mode: "VERIFY" as const,
    eyebrow: "03 // SENTINEL-2 L2A & CRYPTOGRAPHIC MRV",
    copy: "Post-restoration outcomes are verified directly from Sentinel-2 L2A Cloud-Optimized GeoTIFF windows (NDWI, NDVI, MNDWI water spread) and sealed into SHA-256 verifiable DPR & MRV certificates.",
  },
] as const;

export function SplitWaterHero({
  aggregates,
  topRecommendation,
}: {
  aggregates: OverviewAggregates | null;
  topRecommendation: TopRecommendationData | null;
}) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const activeSlide = SLIDE_MODES[slideIdx] ?? SLIDE_MODES[0];

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (reduced || coarse) return;

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let raf = 0;

    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 18;
      const ny = (e.clientY / window.innerHeight - 0.5) * 14;
      targetX = Math.max(-10, Math.min(10, nx));
      targetY = Math.max(-10, Math.min(10, ny));
    };

    const tick = () => {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      setParallax({ x: curX, y: curY });
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section className="relative min-h-dvh pt-28 pb-16 px-4 sm:px-6 lg:pl-28 lg:pr-10 overflow-hidden flex items-center">
      {/* Real water photography background + slow Ken Burns */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        <img
          src="/media/hero-water-aerial.jpg"
          alt="Aerial turquoise water wave surface"
          className="w-full h-full object-cover animate-ken-burns opacity-70"
          style={{
            transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0) scale(1.06)`,
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(125deg, rgba(4,21,27,0.88) 0%, rgba(7,34,43,0.68) 50%, rgba(14,74,92,0.58) 100%)",
          }}
        />
        <WaterCausticsCanvas />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1440px] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Editorial Column (cols 1-7) */}
        <div className="lg:col-span-7 space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-aqua">
              {activeSlide.eyebrow}
            </span>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-abyss/70 px-3 py-1">
              {SLIDE_MODES.map((s, idx) => (
                <button
                  key={s.index}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Hero operational mode ${s.index} ${s.mode}`}
                  className={`font-mono text-[11px] px-2 py-0.5 rounded-full transition-colors ${
                    idx === slideIdx
                      ? "bg-rechargeLime text-darkText font-bold"
                      : "text-inkMuted hover:text-inkLight"
                  }`}
                >
                  {s.index}
                </button>
              ))}
              <span className="font-mono text-[11px] text-inkMuted pl-1">/ 03</span>
            </div>
          </div>

          <h1 className="font-display uppercase tracking-[0.01em] leading-[0.86] text-[clamp(3.75rem,9vw,9.25rem)] select-none">
            <span className="block text-inkLight">JAL</span>
            <span
              className="block water-text-mask"
              style={{
                backgroundImage:
                  "linear-gradient(110deg, #38BDF8 0%, #5EEAD4 35%, #F8FAFC 55%, #A3E635 100%)",
              }}
            >
              DRISHTI
            </span>
          </h1>

          <p className="text-base sm:text-lg text-inkMuted max-w-2xl leading-relaxed">
            {activeSlide.copy}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/map"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-rechargeLime text-darkText font-semibold text-sm px-6 py-3 hover:bg-limeDeep transition-colors"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Explore Live Map</span>
            </Link>
            <Link
              href="/pipeline"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full border border-white/25 bg-abyss/60 backdrop-blur-md text-inkLight font-medium text-sm px-6 py-3 hover:border-cyanEnergy transition-colors"
            >
              <span>Open Restoration Pipeline</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Live Real KPI Strip */}
          <div className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl">
            <div className="glass-dark rounded-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-inkMuted">
                Mapped Structures
              </p>
              <p className="font-display text-4xl tabular-metrics text-inkLight mt-1">
                {aggregates ? formatNumber(aggregates.totalStructures) : "—"}
              </p>
              <p className="font-mono text-[11px] text-aqua mt-0.5">
                {aggregates && aggregates.totalStructures > 0
                  ? `${aggregates.enrichedCount} enriched`
                  : "Awaiting district scan"}
              </p>
            </div>

            <div className="glass-dark rounded-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-inkMuted">
                Est. Recharge Impact
              </p>
              <p className="font-display text-4xl tabular-metrics text-rechargeLime mt-1">
                {aggregates && aggregates.scoredCount > 0
                  ? `${formatNumber(aggregates.totalRechargeM3Yr)}`
                  : "—"}
              </p>
              <p className="font-mono text-[11px] text-inkMuted mt-0.5">
                {aggregates && aggregates.scoredCount > 0 ? "m3 / year cohort" : "No scored cohort"}
              </p>
            </div>

            <div className="glass-dark rounded-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-inkMuted">
                Avg Cost / m3
              </p>
              <p className="font-display text-4xl tabular-metrics text-cyanEnergy mt-1">
                {aggregates && aggregates.avgCostPerM3Inr !== null
                  ? `₹${aggregates.avgCostPerM3Inr.toFixed(1)}`
                  : "—"}
              </p>
              <p className="font-mono text-[11px] text-inkMuted mt-0.5">
                {aggregates && aggregates.scoredCount > 0
                  ? `${aggregates.scoredCount} ranked sites`
                  : "Cited SOR rates active"}
              </p>
            </div>
          </div>
        </div>

        {/* Right HUD Column (cols 8-12) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            <TelemetryChip
              icon={<Radio className="w-3.5 h-3.5" />}
              label="SATELLITE"
              value={aggregates?.lastExternalProvider ? "SENTINEL-2 L2A" : "STAC READY"}
              tone="cyan"
            />
            <TelemetryChip
              icon={<Layers className="w-3.5 h-3.5" />}
              label="VALIDATED"
              value={aggregates ? String(aggregates.validatedCount) : "0"}
              tone="lime"
            />
          </div>

          <HeroRecommendationCard recommendation={topRecommendation} mode={activeSlide.mode} />

          <div className="glass-dark rounded-panel p-5 flex items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-aqua">
                Cohort Composite Index
              </p>
              <p className="text-sm text-inkMuted mt-1">
                {aggregates && aggregates.avgCompositeScore !== null
                  ? `Mean priority across ${aggregates.scoredCount} validated sites.`
                  : "Complete site validation to compute cohort percentile index."}
              </p>
            </div>
            <CircularGauge
              size={156}
              value={aggregates?.avgCompositeScore ?? null}
              label="AVG SCORE"
              sublabel={aggregates ? `${aggregates.scoredCount} sites` : undefined}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
