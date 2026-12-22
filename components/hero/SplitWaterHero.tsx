"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, ChevronDown, Compass, Layers, Radio, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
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

export function SplitWaterHero({
  aggregates,
}: {
  aggregates: OverviewAggregates | null;
}) {
  const heroRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroScale = useTransform(scrollYProgress, [0, 1], [1, 0.94]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.85], [1, 0.15]);
  const scrollHintOpacity = useTransform(scrollYProgress, [0, 0.25], [1, 0]);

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
      const nx = (e.clientX / window.innerWidth - 0.5) * 14;
      const ny = (e.clientY / window.innerHeight - 0.5) * 10;
      targetX = Math.max(-8, Math.min(8, nx));
      targetY = Math.max(-8, Math.min(8, ny));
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
    <section
      ref={heroRef}
      className="relative min-h-dvh pt-24 sm:pt-28 pb-28 lg:pb-12 px-4 sm:px-6 lg:pl-24 lg:pr-10 overflow-hidden flex flex-col justify-between"
    >
      {/* Split-Waterline Dual-Layer Real Photography Background */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-x-0 top-0 h-[48%] overflow-hidden"
          style={{
            transform: `translate3d(${parallax.x * 0.5}px, ${parallax.y * 0.5}px, 0) scale(1.04)`,
          }}
        >
          <img
            src="/media/hero-water-aerial.jpg"
            alt="Aerial ocean and freshwater surface"
            className="w-full h-full object-cover animate-ken-burns opacity-75"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(4,21,27,0.8) 0%, rgba(14,74,92,0.5) 85%, rgba(56,189,248,0.28) 100%)",
            }}
          />
        </div>

        <div
          className="absolute inset-x-0 bottom-0 h-[54%] overflow-hidden"
          style={{
            transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0) scale(1.05)`,
          }}
        >
          <img
            src="/media/split-waterline.jpg"
            alt="Subsurface water ripples and aquifer light refraction"
            className="w-full h-full object-cover opacity-65"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(14,74,92,0.55) 0%, rgba(7,34,43,0.86) 55%, rgba(4,21,27,0.98) 100%)",
            }}
          />
        </div>

        {/* Luminous Waterline Meniscus */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-[47.5%] h-[2px] bg-gradient-to-r from-transparent via-aqua/75 to-transparent shadow-[0_0_24px_rgba(94,234,212,0.75)]"
        />

        <WaterCausticsCanvas />
      </div>

      {/* Main Centered Hero Narrative */}
      <motion.div
        style={reducedMotion ? undefined : { scale: heroScale, opacity: heroOpacity }}
        className="relative z-10 mx-auto my-auto w-full max-w-[1200px] flex flex-col items-center text-center space-y-4 sm:space-y-6 py-2 sm:py-6"
      >
        {/* Animated Live Status Pills */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="flex flex-wrap items-center justify-center gap-3"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-cyanEnergy/40 bg-abyss/80 backdrop-blur-md px-3.5 py-1.5 font-mono text-[11px] text-cyanEnergy">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rechargeLime opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-rechargeLime" />
            </span>
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              SENTINEL-2 STAC • {aggregates?.lastExternalProvider ? "LIVE SYNCED" : "READY"}
            </span>
          </span>

          <TelemetryChip
            icon={<ShieldCheck className="w-3.5 h-3.5" />}
            label="MRV PROTOCOL"
            value="SHA-256 VERIFIABLE"
            tone="cyan"
          />

          <TelemetryChip
            icon={<Layers className="w-3.5 h-3.5" />}
            label="STRUCTURES"
            value={
              aggregates && aggregates.totalStructures > 0
                ? `${formatNumber(aggregates.totalStructures)} MAPPED`
                : "POSTGIS ACTIVE"
            }
            tone="lime"
          />
        </motion.div>

        {/* Mission Display Headline */}
        <motion.h1
          initial={reducedMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.08 }}
          className="space-y-3"
        >
          <span className="block font-mono text-xs sm:text-sm uppercase tracking-[0.26em] text-aqua">
            JALDRISHTI // HYDRO-MRV INDIA
          </span>
          <span
            className="block font-display uppercase tracking-[0.015em] leading-[0.88] text-[clamp(3.2rem,8.2vw,7.4rem)] water-text-mask"
            style={{
              backgroundImage:
                "linear-gradient(180deg, #F8FAFC 0%, #F8FAFC 52%, #5EEAD4 78%, #A3E635 100%)",
            }}
          >
            Seeing Every Drop.
            <br />
            Verifying Every Tank.
          </span>
        </motion.h1>

        <motion.p
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.16 }}
          className="text-sm sm:text-base md:text-lg text-inkMuted max-w-2xl leading-relaxed"
        >
          India is losing ancient tanks, baolis, and eris faster than records can track. JALDRISHTI
          unites OpenStreetMap geometry, NASA POWER climate, SoilGrids hydrology, AWS Terrarium D8
          catchments, and Copernicus Sentinel-2 MRV to turn restoration rupees into proven groundwater.
        </motion.p>

        {/* Primary Dual CTAs */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.24 }}
          className="flex flex-wrap items-center justify-center gap-3.5 pt-2"
        >
          <Link
            href="/map"
            className="min-h-[48px] inline-flex items-center gap-2 rounded-full bg-rechargeLime text-darkText font-semibold text-sm px-7 py-3 shadow-[0_0_32px_rgba(163,230,53,0.38)] hover:bg-limeDeep hover:-translate-y-0.5 transition-all"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>Explore 3D/2D Madurai Map</span>
          </Link>
          <Link
            href="/detection"
            className="min-h-[48px] inline-flex items-center gap-2 rounded-full border border-white/25 bg-abyss/70 backdrop-blur-md text-inkLight font-medium text-sm px-6 py-3 hover:border-cyanEnergy hover:-translate-y-0.5 transition-all"
          >
            <span>Run District Scan</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </motion.div>
      </motion.div>

      {/* Unclipped Bottom Scroll Narrative Indicator */}
      <motion.div
        style={reducedMotion ? undefined : { opacity: scrollHintOpacity }}
        className="relative z-10 mx-auto flex flex-col items-center gap-1.5 pb-4 lg:pb-0"
      >
        <a
          href="#section-crisis"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-abyss/75 backdrop-blur-md px-4 py-1.5 font-mono text-[11px] uppercase tracking-widest text-aqua hover:border-cyanEnergy transition-colors"
        >
          <span>Scroll Catchment Story</span>
          <motion.span
            animate={reducedMotion ? undefined : { y: [0, 4, 0] }}
            transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
          >
            <ChevronDown className="w-3.5 h-3.5 text-rechargeLime" />
          </motion.span>
        </a>
      </motion.div>
    </section>
  );
}
