"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown, Compass, Layers } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { JaldrishtiEmblem } from "@/components/brand/JaldrishtiEmblem";

gsap.registerPlugin(ScrollTrigger);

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
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const bgImg = bgImgRef.current;
    const content = contentRef.current;
    const bar = progressBarRef.current;
    if (!section || !bgImg || !content) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        content.querySelectorAll("[data-hero-reveal]"),
        { y: 26, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          stagger: 0.12,
          ease: "power3.out",
        }
      );

      gsap.to(bgImg, {
        scale: 1.09,
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });

      if (bar) {
        gsap.fromTo(
          bar,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            scrollTrigger: {
              trigger: section,
              start: "top top",
              end: "bottom top",
              scrub: true,
            },
          }
        );
      }
    }, section);

    return () => ctx.revert();
  }, []);

  const mappedCount = overview?.aggregates.totalStructures ?? 0;

  return (
    <section
      id="hero"
      ref={sectionRef}
      className="relative min-h-[100dvh] w-full overflow-hidden bg-[#1E2F2A] text-[#F5F8F2] flex flex-col justify-between pt-28 pb-10 sm:pb-12 px-4 sm:px-8"
    >
      {/* Full-bleed authentic traditional water-heritage aerial/architecture */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        <img
          ref={bgImgRef}
          src="/media/rani-ki-vav.jpg"
          alt="Subterranean stone stepwell terraces of Rani ki Vav in India"
          className="w-full h-full object-cover object-center will-change-transform"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(24,38,34,0.72) 0%, rgba(52,75,69,0.52) 48%, rgba(24,38,34,0.88) 100%)",
          }}
        />
      </div>

      {/* Top Documentary Telemetry Strip */}
      <div className="relative z-10 mx-auto w-full max-w-[1320px] flex flex-wrap items-center justify-between gap-3 pt-2">
        <div
          data-hero-reveal
          className="inline-flex items-center gap-2.5 rounded-full bg-[#1E2F2A]/75 backdrop-blur-md border border-[#B9D9CC]/35 px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#DCEBDD]"
        >
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E9B94D] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#E9B94D]" />
          </span>
          <span>Chapter 01 · Madurai Pilot &amp; National Registry</span>
        </div>

        <div
          data-hero-reveal
          className="inline-flex items-center gap-2 rounded-full bg-[#1E2F2A]/75 backdrop-blur-md border border-[#B9D9CC]/30 px-4 py-1.5 font-mono text-[11px] text-[#DCEBDD] tabular-metrics"
        >
          <Layers className="w-3.5 h-3.5 text-[#E9B94D]" aria-hidden="true" />
          <span>
            {mappedCount > 0 ? `${mappedCount} OSM Structures Mapped` : "OpenStreetMap + Sentinel-2 Ready"}
          </span>
        </div>
      </div>

      {/* Center Editorial Documentary Headline */}
      <div
        ref={contentRef}
        className="relative z-10 mx-auto my-auto w-full max-w-[1100px] text-center space-y-6 py-8"
      >
        <p
          data-hero-reveal
          className="inline-flex items-center justify-center gap-2 font-mono text-xs uppercase tracking-[0.24em] text-[#D7B66C]"
        >
          <JaldrishtiEmblem variant="mono-light" size={20} />
          <span>JALDRISHTI · Hydro-MRV India</span>
        </p>

        <h1
          data-hero-reveal
          className="font-serif font-semibold text-[clamp(2.65rem,6.4vw,5.6rem)] leading-[0.98] tracking-tight text-[#F5F8F2] max-w-4xl mx-auto"
        >
          Water remembers. We must restore.
        </h1>

        <p
          data-hero-reveal
          className="mx-auto max-w-2xl text-base sm:text-lg text-[#DCEBDD] leading-relaxed font-normal"
        >
          Reimagining India&apos;s traditional water heritage through artificial intelligence,
          geospatial intelligence and community participation.
        </p>

        <div
          data-hero-reveal
          className="flex flex-wrap items-center justify-center gap-4 pt-2"
        >
          <Link
            href="/map"
            className="min-h-[48px] inline-flex items-center gap-2.5 rounded-full bg-[#E9B94D] text-[#1E2F2A] font-semibold text-sm px-7 py-3 shadow-lg hover:bg-[#f1c866] hover:-translate-y-0.5 transition-all"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>Explore JALDRISHTI</span>
          </Link>

          <a
            href="#mission"
            className="min-h-[48px] inline-flex items-center gap-2 rounded-full border border-[#DCEBDD]/50 bg-[#1E2F2A]/65 backdrop-blur-md text-[#F5F8F2] font-medium text-sm px-7 py-3 hover:bg-[#344B45] hover:-translate-y-0.5 transition-all"
          >
            <span>Discover Our Mission</span>
          </a>
        </div>
      </div>

      {/* Bottom Scroll & Documentary Progress */}
      <div className="relative z-10 mx-auto w-full max-w-[1320px] flex flex-col sm:flex-row items-center justify-between gap-4 pb-14 lg:pb-0">
        <a
          href="#heritage"
          className="inline-flex items-center gap-2 rounded-full border border-[#DCEBDD]/35 bg-[#1E2F2A]/70 backdrop-blur-sm px-4 py-2 font-mono text-[11px] uppercase tracking-widest text-[#DCEBDD] hover:border-[#E9B94D] transition-colors"
        >
          <span>Scroll Documentary</span>
          <ArrowDown className="w-3.5 h-3.5 text-[#E9B94D]" aria-hidden="true" />
        </a>

        <div className="flex items-center gap-3 w-full sm:w-56">
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#B9D9CC] shrink-0">
            Scene 01 / 10
          </span>
          <div className="h-1 flex-1 rounded-full bg-[#F5F8F2]/20 overflow-hidden">
            <div
              ref={progressBarRef}
              className="h-full bg-[#E9B94D] origin-left"
              style={{ transform: "scaleX(0.1)" }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
