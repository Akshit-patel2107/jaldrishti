"use client";

import { ArrowRight, ChevronDown } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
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
  const mappedCount = overview?.aggregates.totalStructures ?? 0;

  return (
    <section
      id="hero"
      aria-labelledby="hero-heading"
      className="relative min-h-[min(92vh,880px)] w-full overflow-hidden bg-[#1E2F2A] text-[#F5F8F2] flex flex-col justify-end pt-28 pb-10 sm:pb-14 px-4 sm:px-6 lg:px-8"
    >
      {/* Full-bleed authentic Indian stepwell/tank heritage photograph */}
      <div className="absolute inset-0 z-0">
        <Image
          src="/media/modhera-kund.jpg"
          alt="Stepped sandstone reservoir terraces of Surya Kund in Gujarat retaining monsoon recharge water"
          fill
          priority
          sizes="100vw"
          quality={85}
          className="object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(22,35,31,0.72) 0%, rgba(30,47,42,0.58) 42%, rgba(22,35,31,0.92) 100%)",
          }}
        />
      </div>

      {/* Main Above-the-Fold Grid */}
      <div className="relative z-10 mx-auto w-full max-w-[1280px] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end my-auto py-6">
        {/* Left/Primary Editorial Column: 1. Headline, 2. Sentence, 3. Single Primary CTA */}
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#E9B94D]">
            <JaldrishtiEmblem variant="mono-light" size={18} />
            <span>JALDRISHTI · India Water Heritage Intelligence</span>
          </div>

          <h1
            id="hero-heading"
            className="font-serif font-semibold text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[1.0] tracking-tight text-[#F5F8F2]"
          >
            Water remembers. We must restore.
          </h1>

          <p className="max-w-xl text-base sm:text-lg text-[#E6F0E6] leading-relaxed font-normal">
            India&apos;s traditional stepwells, tanks, and kanmais are vanishing under silt and
            encroachment—JALDRISHTI combines satellite imagery, hydrology, and community surveys to
            prioritise systematic restoration.
          </p>

          <div className="pt-2">
            <Link
              href="/map"
              className="min-h-[48px] inline-flex items-center gap-2.5 rounded-full bg-[#E9B94D] text-[#1E2F2A] font-semibold text-sm sm:text-base px-7 py-3.5 shadow-[0_10px_28px_rgba(18,30,27,0.35)] hover:bg-[#f0c565] hover:-translate-y-0.5 transition-all duration-200"
            >
              <span>Explore JALDRISHTI</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Right Grounding Visual Evidence Plate (Real Madurai Geospatial Capture) */}
        <div className="lg:col-span-5">
          <figure className="rounded-panel overflow-hidden border border-[#B9D9CC]/30 bg-[#1E2F2A]/90 shadow-[0_18px_46px_rgba(14,24,21,0.42)]">
            <div className="relative aspect-[16/10] w-full bg-[#294C40]">
              <Image
                src="/media/madurai-satellite-esri.jpg"
                alt="Orbital satellite view of the Vaigai River tank cascade across Madurai, Tamil Nadu"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 480px"
                quality={82}
                className="object-cover"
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
        </div>
      </div>

      {/* Unobtrusive Scroll Anchor & Source Line */}
      <div className="relative z-10 mx-auto w-full max-w-[1280px] pt-6 border-t border-[#F5F8F2]/15 flex flex-wrap items-center justify-between gap-4">
        <p className="font-mono text-[11px] text-[#DCEBDD]">
          Cover: Surya Kund, Modhera (Bernard Gagnon · CC BY-SA 3.0) · Inset: Madurai Vaigai Cascade (Esri World Imagery)
        </p>
        <a
          href="#heritage"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#E9B94D] hover:text-[#F5F8F2] transition-colors min-h-[44px]"
        >
          <span>Continue to Heritage Story</span>
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
