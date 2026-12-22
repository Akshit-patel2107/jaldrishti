"use client";

import { ArrowRight, Compass, Layers, Radio } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatNumber } from "@/lib/utils";
import { TelemetryChip } from "../glass/TelemetryChip";
import { WaterCausticsCanvas } from "./WaterCausticsCanvas";

export interface OverviewAggregates {
  totalStructures: number;
  enrichedCount: number;
  validatedCount: number;
  scoredCount: number;
  monitoringCount?: number;
  highPriorityCount?: number;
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
    headline: "JALDRISHTI",
    eyebrow: "INDIA-FIRST TRADITIONAL WATER BODY RESTORATION INTELLIGENCE",
    copy: "India is losing its ancient water infrastructure before anyone has mapped it — JALDRISHTI discovers real baolis, tanks, kunds, eris, and ponds from OpenStreetMap and enriches every site with NASA POWER, SoilGrids, Terrarium D8, and Sentinel-2.",
  },
  {
    index: "02",
    mode: "PRIORITISE" as const,
    headline: "RECHARGE",
    eyebrow: "02 // HYDROLOGICAL & 0/1 KNAPSACK BUDGET OPTIMISATION",
    copy: "Every eligible structure is scored transparently using SCS Curve Number daily runoff, HSG infiltration factors, cited CPWD Schedule of Rates, and an exact knapsack optimizer maximising m3/yr recharge per rupee.",
  },
  {
    index: "03",
    mode: "VERIFY" as const,
    headline: "VERIFIED",
    eyebrow: "03 // SENTINEL-2 L2A & SHA-256 MRV CERTIFICATION",
    copy: "Post-restoration outcomes are proven directly from Sentinel-2 L2A Cloud-Optimized GeoTIFF windows (NDWI, NDVI, MNDWI water spread) and sealed into verifiable DPR & MRV certificates.",
  },
] as const;

export function SplitWaterHero({
  aggregates,
}: {
  aggregates: OverviewAggregates | null;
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
      const nx = (e.clientX / window.innerWidth - 0.5) * 16;
      const ny = (e.clientY / window.innerHeight - 0.5) * 12;
      targetX = Math.max(-9, Math.min(9, nx));
      targetY = Math.max(-9, Math.min(9, ny));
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
    <section className="relative min-h-[92dvh] pt-28 pb-28 px-4 sm:px-6 lg:pl-24 lg:pr-10 overflow-hidden flex flex-col justify-center">
      {/* SeaGuard Split-Waterline Dual-Layer Real Photography */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        {/* Upper surface sky/water layer (0% - 48%) */}
        <div
          className="absolute inset-x-0 top-0 h-[48%] overflow-hidden"
          style={{
            transform: `translate3d(${parallax.x * 0.6}px, ${parallax.y * 0.6}px, 0) scale(1.04)`,
          }}
        >
          <img
            src="/media/hero-water-aerial.jpg"
            alt="Aerial ocean and water wave surface"
            className="w-full h-full object-cover animate-ken-burns opacity-75"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(4,21,27,0.75) 0%, rgba(14,74,92,0.45) 85%, rgba(56,189,248,0.28) 100%)",
            }}
          />
        </div>

        {/* Lower underwater depth / caustics layer (48% - 100%) */}
        <div
          className="absolute inset-x-0 bottom-0 h-[54%] overflow-hidden"
          style={{
            transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0) scale(1.05)`,
          }}
        >
          <img
            src="/media/split-waterline.jpg"
            alt="Subsurface water ripples and sunlight rays"
            className="w-full h-full object-cover opacity-65"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(14,74,92,0.52) 0%, rgba(7,34,43,0.82) 55%, rgba(4,21,27,0.98) 100%)",
            }}
          />
        </div>

        {/* Crisp glowing waterline meniscus */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-[47.5%] h-[2px] bg-gradient-to-r from-transparent via-aqua/75 to-transparent shadow-[0_0_24px_rgba(94,234,212,0.75)]"
        />

        <WaterCausticsCanvas />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1440px] flex flex-col items-center text-center space-y-6">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <TelemetryChip
            icon={<Radio className="w-3.5 h-3.5" />}
            label="SENTINEL-2"
            value={aggregates?.lastExternalProvider ? "LIVE SYNCED" : "STAC READY"}
            tone="cyan"
          />
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-abyss/75 backdrop-blur-md px-3 py-1">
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
          <TelemetryChip
            icon={<Layers className="w-3.5 h-3.5" />}
            label="MAPPED"
            value={aggregates ? formatNumber(aggregates.totalStructures) : "0"}
            tone="lime"
          />
        </div>

        <p className="font-mono text-xs sm:text-sm uppercase tracking-[0.22em] text-aqua max-w-3xl">
          {activeSlide.eyebrow}
        </p>

        {/* Monumental Display Type Straddling the Split Waterline */}
        <h1 className="font-display uppercase tracking-[0.02em] leading-[0.84] text-[clamp(4.25rem,13vw,11.5rem)] select-none relative">
          <span
            className="block water-text-mask"
            style={{
              backgroundImage:
                "linear-gradient(180deg, #F8FAFC 0%, #F8FAFC 47%, rgba(94,234,212,0.88) 51%, rgba(56,189,248,0.65) 100%)",
            }}
          >
            {activeSlide.headline}
          </span>
        </h1>

        <p className="text-sm sm:text-base text-inkMuted max-w-2xl leading-relaxed">
          {activeSlide.copy}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/map"
            className="min-h-[46px] inline-flex items-center gap-2 rounded-full bg-rechargeLime text-darkText font-semibold text-sm px-7 py-3 shadow-[0_0_32px_rgba(163,230,53,0.35)] hover:bg-limeDeep transition-colors"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>View Live Dashboard</span>
          </Link>
          <Link
            href="/detection"
            className="min-h-[46px] inline-flex items-center gap-2 rounded-full border border-white/25 bg-abyss/65 backdrop-blur-md text-inkLight font-medium text-sm px-6 py-3 hover:border-cyanEnergy transition-colors"
          >
            <span>Run District Scan</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
