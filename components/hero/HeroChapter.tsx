"use client";

import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowRight, ChevronDown } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { JaldrishtiEmblem } from "@/components/brand/JaldrishtiEmblem";

export interface OverviewPayloadHero {
  meta?: { total: number; dbConnected: boolean };
  aggregates: {
    totalStructures: number;
    enrichedCount: number;
    validatedCount: number;
    scoredCount: number;
    monitoringCount: number;
    highPriorityCount: number;
    totalRechargeM3Yr: number;
    totalCostInr: number;
    avgCostPerM3Inr: number | null;
    avgCompositeScore: number | null;
    lastExternalSyncAt: string | null;
    lastExternalProvider: string | null;
  };
}

export function HeroChapter({ overview }: { overview: OverviewPayloadHero | null }) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 26,
    mass: 0.4,
  });

  const bgScale = useTransform(smoothProgress, [0, 1], [1, 1.1]);
  const bgY = useTransform(smoothProgress, [0, 1], ["0%", "10%"]);
  const textY = useTransform(smoothProgress, [0, 1], [0, -28]);
  const cardY = useTransform(smoothProgress, [0, 1], [0, -44]);

  const mappedCount = overview?.aggregates.totalStructures ?? 0;

  return (
    <section
      id="hero"
      ref={sectionRef}
      aria-labelledby="hero-heading"
      className="relative min-h-[min(92vh,880px)] w-full overflow-hidden bg-[#1E2F2A] text-[#F5F8F2] flex flex-col justify-end pt-28 pb-10 sm:pb-14 px-4 sm:px-6 lg:px-8"
    >
      {/* Full-bleed authentic Indian stepwell/tank heritage photograph with scroll parallax */}
      <motion.div
        style={reduced ? undefined : { scale: bgScale, y: bgY }}
        className="absolute inset-0 z-0 will-change-transform"
      >
        <Image
          src="/media/modhera-kund.jpg"
          alt="Stepped sandstone reservoir terraces of Surya Kund in Gujarat retaining monsoon recharge water"
          fill
          priority
          sizes="100vw"
          quality={85}
          className="object-cover object-center animate-ken-burns"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(22,35,31,0.72) 0%, rgba(30,47,42,0.58) 42%, rgba(22,35,31,0.92) 100%)",
          }}
        />
      </motion.div>

      {/* Main Above-the-Fold Grid */}
      <div className="relative z-10 mx-auto w-full max-w-[1280px] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end my-auto py-6">
        {/* Left/Primary Editorial Column */}
        <motion.div
          style={reduced ? undefined : { y: textY }}
          className="lg:col-span-7 space-y-6 will-change-transform"
        >
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#E9B94D]"
          >
            <JaldrishtiEmblem variant="mono-light" size={18} />
            <span>JALDRISHTI · India Water Heritage Intelligence</span>
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E9B94D] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#E9B94D]" />
            </span>
          </motion.div>

          <motion.h1
            id="hero-heading"
            initial={reduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="font-serif font-semibold text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[1.0] tracking-tight text-[#F5F8F2]"
          >
            Water remembers. We must restore.
          </motion.h1>

          <motion.p
            initial={reduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-xl text-base sm:text-lg text-[#E6F0E6] leading-relaxed font-normal"
          >
            India&apos;s traditional stepwells, tanks, and kanmais are vanishing under silt and
            encroachment—JALDRISHTI combines satellite imagery, hydrology, and community surveys to
            prioritise systematic restoration.
          </motion.p>

          <motion.div
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="pt-2"
          >
            <Link
              href="/map"
              className="group min-h-[48px] inline-flex items-center gap-2.5 rounded-full bg-[#E9B94D] text-[#1E2F2A] font-semibold text-sm sm:text-base px-7 py-3.5 shadow-[0_10px_28px_rgba(18,30,27,0.35)] hover:bg-[#f0c565] hover:-translate-y-0.5 transition-all duration-200"
            >
              <span>Explore JALDRISHTI</span>
              <ArrowRight
                className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </motion.div>
        </motion.div>

        {/* Right Grounding Visual Evidence Plate with orbital scanline */}
        <motion.div
          style={reduced ? undefined : { y: cardY }}
          initial={reduced ? false : { opacity: 0, scale: 0.97, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5 will-change-transform"
        >
          <figure className="rounded-panel overflow-hidden border border-[#B9D9CC]/30 bg-[#1E2F2A]/90 shadow-[0_18px_46px_rgba(14,24,21,0.42)]">
            <div className="relative aspect-[16/10] w-full bg-[#294C40] overflow-hidden">
              <Image
                src="/media/madurai-satellite-esri.jpg"
                alt="Orbital satellite view of the Vaigai River tank cascade across Madurai, Tamil Nadu"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 480px"
                quality={82}
                className="object-cover"
              />
              {/* Subtle Sentinel-2 orbital swath scanline */}
              <div
                aria-hidden="true"
                className="animate-sentinel-sweep pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-transparent via-[#5EEAD4]/25 to-transparent border-b border-[#E9B94D]/45"
              />
            </div>
            <figcaption className="px-5 py-4 space-y-1.5 border-t border-[#B9D9CC]/20">
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#E9B94D]">
                <span>MADURAI PILOT · VAIGAI BASIN</span>
                <span className="tabular-metrics">9.925°N, 78.120°E</span>
              </div>
              <p className="text-xs sm:text-sm text-[#DCEBDD] leading-relaxed min-h-[2.75rem]">
                {mappedCount > 0
                  ? `${mappedCount.toLocaleString("en-IN")} traditional structures indexed from OpenStreetMap, enriched with Sentinel-2 L2A & D8 catchment data.`
                  : "Live platform integrating OpenStreetMap water inventories, Sentinel-2 L2A bands, and hydro-catchment models."}
              </p>
            </figcaption>
          </figure>
        </motion.div>
      </div>

      {/* Scroll Cue & Source Line */}
      <div className="relative z-10 mx-auto w-full max-w-[1280px] pt-6 border-t border-[#F5F8F2]/15 flex flex-wrap items-center justify-between gap-4">
        <p className="font-mono text-[11px] text-[#DCEBDD]">
          Cover: Surya Kund, Modhera (Bernard Gagnon · CC BY-SA 3.0) · Inset: Madurai Vaigai Cascade (Esri World Imagery)
        </p>
        <a
          href="#heritage"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#E9B94D] hover:text-[#F5F8F2] transition-colors min-h-[44px]"
        >
          <span>Continue to Heritage Story</span>
          <ChevronDown className="w-4 h-4 animate-bounce motion-reduce:animate-none" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
