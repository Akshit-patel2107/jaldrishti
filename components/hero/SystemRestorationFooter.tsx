"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, Compass, MapPin, Users } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { JaldrishtiEmblem } from "@/components/brand/JaldrishtiEmblem";
import { AnimatedCounter } from "@/components/data/AnimatedCounter";
import type { MapWaterBodyItem } from "@/components/map/MapExplorer";
import { Skeleton } from "@/components/states/Skeleton";

gsap.registerPlugin(ScrollTrigger);

const MaduraiCascadeMiniMap = dynamic(
  () => import("./MaduraiCascadeMiniMap").then((m) => m.MaduraiCascadeMiniMap),
  {
    ssr: false,
    loading: () => <Skeleton className="w-full h-[500px] rounded-panel" />,
  }
);

const RESTORATION_STEPS = [
  {
    num: "01",
    title: "Identify",
    subtitle: "OpenStreetMap & Historical Basin Ingestion",
    description:
      "Resolve district administrative boundaries and harvest traditional kanmais, eris, baolis, and temple tanks directly from OSM Overpass and field reports.",
    image: "/media/madurai-satellite-esri.jpg",
    badge: "OBSERVED_SATELLITE · OSM OVERPASS",
    href: "/detection",
  },
  {
    num: "02",
    title: "Assess",
    subtitle: "Climate, Soil, D8 Terrain & Spectral Loss",
    description:
      "Cross-reference NASA POWER multi-year rainfall, ISRIC SoilGrids texture, AWS Terrarium D8 upstream catchments, and 30-year JRC vs Sentinel-2 surface spread.",
    image: "/media/madurai-lake-aerial.jpg",
    badge: "MODELLED_ESTIMATE · STAC + DEM",
    href: "/lost",
  },
  {
    num: "03",
    title: "Prioritise",
    subtitle: "Budget-Constrained Knapsack Ranking",
    description:
      "Score every structure transparently across 0–100 drivers and solve 0/1 knapsack budget allocation to maximize groundwater recharge yield per rupee.",
    image: "/media/modhera-kund.jpg",
    badge: "MODELLED_ESTIMATE · CPWD/MGNREGS",
    href: "/pipeline",
  },
  {
    num: "04",
    title: "Restore",
    subtitle: "Citizen Ground Truth & Accountable Works",
    description:
      "Gram Panchayats, officials, and NGOs verify desilting milestones with GPS-locked field photos, community validation logs, and transparent contractor tracking.",
    image: "/media/community-survey.jpg",
    badge: "FIELD_VERIFIED · CITIZEN + OFFICIAL",
    href: "/citizen",
  },
  {
    num: "05",
    title: "Monitor",
    subtitle: "Sentinel-2 MRV & SHA-256 Certification",
    description:
      "Compare pre- and post-monsoon Sentinel-2 L2A MNDWI water spread and seal immutable DPR audit packages with public SHA-256 cryptographic verification.",
    image: "/media/madurai-degraded-eri.jpg",
    badge: "OBSERVED_SATELLITE · SHA-256 MRV",
    href: "/validate",
  },
] as const;

export interface OverviewFooterData {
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

export function SystemRestorationFooter({
  overview,
  maduraiItems,
}: {
  overview: OverviewFooterData | null;
  maduraiItems: MapWaterBodyItem[];
}) {
  const processSectionRef = useRef<HTMLElement | null>(null);
  const processImgRef = useRef<HTMLImageElement | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  useEffect(() => {
    const section = processSectionRef.current;
    if (!section) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px)", () => {
      const stepEls = Array.from(section.querySelectorAll<HTMLElement>("[data-process-step]"));
      stepEls.forEach((el, idx) => {
        ScrollTrigger.create({
          trigger: el,
          start: "top 55%",
          end: "bottom 45%",
          onEnter: () => setActiveStepIdx(idx),
          onEnterBack: () => setActiveStepIdx(idx),
        });
      });
    });

    return () => mm.revert();
  }, []);

  useEffect(() => {
    const img = processImgRef.current;
    if (!img) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(
      img,
      { clipPath: "inset(0 28% 0 0)", scale: 1.04 },
      { clipPath: "inset(0 0% 0 0)", scale: 1, duration: 0.55, ease: "power2.out" }
    );
  }, [activeStepIdx]);

  const agg = overview?.aggregates;
  const activeStep = RESTORATION_STEPS[activeStepIdx] ?? RESTORATION_STEPS[0];

  return (
    <>
      {/* SCENE 06 — UNDERSTANDING THE WATER SYSTEM (LIVE INTERACTIVE GIS) */}
      <section className="bg-[#F5F8F2] text-[#1E2F2A] py-20 sm:py-28 px-4 sm:px-8 border-b border-[#B9D9CC]">
        <div className="mx-auto max-w-[1320px] space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#398B78]">
                Scene 06 · Live Madurai Tank Cascade System
              </span>
              <h2 className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04]">
                Every kanmai feeds the next. Restore the system, not just one basin.
              </h2>
            </div>
            <Link
              href="/map"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#344B45] text-[#F5F8F2] px-6 py-2.5 text-sm font-medium hover:bg-[#398B78] transition-colors shrink-0 self-start lg:self-auto"
            >
              <span>Open Full 3D/2D Explorer</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <MaduraiCascadeMiniMap items={maduraiItems} />
        </div>
      </section>

      {/* SCENE 07 — RESTORATION IS A PROCESS (PINNED / STICKY 5-STEP EDITORIAL SEQUENCE) */}
      <section
        id="restoration"
        ref={processSectionRef}
        className="bg-[#EDF4EC] text-[#1E2F2A] py-20 sm:py-28 px-4 sm:px-8 border-b border-[#B9D9CC]"
      >
        <div className="mx-auto max-w-[1280px]">
          <div className="max-w-2xl space-y-3 mb-14">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#398B78]">
              Scene 07 · Evidence-Based Workflow
            </span>
            <h2 className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04]">
              Restoration is a measured process.
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Step List */}
            <div className="lg:col-span-5 space-y-4">
              {RESTORATION_STEPS.map((st, idx) => {
                const isActive = idx === activeStepIdx;
                return (
                  <div
                    key={st.num}
                    data-process-step={st.num}
                    className={`rounded-card border transition-all p-5 ${
                      isActive
                        ? "bg-[#FFFFFF] border-[#398B78] shadow-[0_14px_32px_rgba(30,47,42,0.08)]"
                        : "bg-[#F5F8F2] border-[#B9D9CC]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveStepIdx(idx)}
                      className="w-full text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#398B78]">
                          STEP {st.num}
                        </span>
                        <span className="font-mono text-[10px] text-[#52645C]">{st.badge}</span>
                      </div>
                      <h3 className="font-serif text-2xl font-semibold text-[#1E2F2A] mt-1">
                        {st.title}
                      </h3>
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#52645C] mt-0.5">
                        {st.subtitle}
                      </p>
                      <p className="text-sm text-[#52645C] leading-relaxed mt-2.5">
                        {st.description}
                      </p>
                    </button>
                    <div className="mt-4 pt-3 border-t border-[#DCEBDD]">
                      <Link
                        href={st.href}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#344B45] hover:text-[#398B78]"
                      >
                        <span>Open {st.title} Module</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sticky Documentary Visual Panel */}
            <div className="lg:col-span-7 lg:sticky lg:top-28">
              <div className="rounded-panel bg-[#FFFFFF] border border-[#B9D9CC] p-4 sm:p-6 shadow-[0_20px_50px_rgba(30,47,42,0.1)] space-y-4">
                <div className="relative aspect-[16/10] w-full rounded-card overflow-hidden border border-[#B9D9CC] bg-[#344B45]">
                  <img
                    ref={processImgRef}
                    key={activeStep.image}
                    src={activeStep.image}
                    alt={`${activeStep.title} stage visual`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <span className="absolute top-4 left-4 rounded-full bg-[#1E2F2A]/85 backdrop-blur-sm border border-[#B9D9CC]/40 px-3.5 py-1 font-mono text-[11px] text-[#E9B94D]">
                    {activeStep.badge}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#398B78]">
                      Active Sequence · {activeStep.num} / 05
                    </p>
                    <p className="font-serif text-xl font-semibold text-[#1E2F2A]">
                      {activeStep.title} — {activeStep.subtitle}
                    </p>
                  </div>
                  <Link
                    href={activeStep.href}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#344B45] text-[#F5F8F2] px-5 py-2 text-xs font-semibold hover:bg-[#398B78] transition-colors"
                  >
                    <span>Launch {activeStep.title}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SCENE 08 — COMMUNITY PARTICIPATION */}
      <section className="bg-[#F5F8F2] text-[#1E2F2A] py-20 sm:py-28 px-4 sm:px-8 border-b border-[#B9D9CC]">
        <div className="mx-auto max-w-[1280px] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#398B78]">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              Scene 08 · Community Stewardship
            </span>
            <h2 className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04]">
              Technology sees the change. Communities make it happen.
            </h2>
            <p className="text-base text-[#52645C] leading-relaxed">
              Every resident, farmer, and panchayat water keeper can submit geotagged encroachment
              or drying alerts with photo evidence, follow official inspection milestones in real
              time, and reopen unresolved complaints if ground work stalls.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="rounded-card bg-[#EDF4EC] border border-[#B9D9CC] p-4">
                <p className="font-mono text-[10px] uppercase text-[#398B78]">01 / Report</p>
                <p className="font-serif text-base font-semibold mt-1">Photo + GPS Pin</p>
                <p className="text-xs text-[#52645C] mt-1">SHA-256 hashed image integrity</p>
              </div>
              <div className="rounded-card bg-[#EDF4EC] border border-[#B9D9CC] p-4">
                <p className="font-mono text-[10px] uppercase text-[#398B78]">02 / Inspect</p>
                <p className="font-serif text-base font-semibold mt-1">Validator Proof</p>
                <p className="text-xs text-[#52645C] mt-1">Official assignment &amp; timeline</p>
              </div>
              <div className="rounded-card bg-[#EDF4EC] border border-[#B9D9CC] p-4">
                <p className="font-mono text-[10px] uppercase text-[#398B78]">03 / Accountable</p>
                <p className="font-serif text-base font-semibold mt-1">Track &amp; Reopen</p>
                <p className="text-xs text-[#52645C] mt-1">Citizen-enforced resolution</p>
              </div>
            </div>
            <div className="pt-2">
              <Link
                href="/citizen"
                className="min-h-[48px] inline-flex items-center gap-2 rounded-full bg-[#344B45] text-[#F5F8F2] px-7 py-3 text-sm font-semibold hover:bg-[#398B78] hover:-translate-y-0.5 transition-all"
              >
                <span>Become Part of the Restoration</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-panel overflow-hidden border border-[#B9D9CC] shadow-[0_22px_54px_rgba(30,47,42,0.12)] bg-[#344B45]">
              <div className="relative aspect-[16/10] w-full">
                <img
                  src="/media/community-survey.jpg"
                  alt="Local watershed steward inspecting an overflowing check dam in Tamil Nadu"
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
                <span className="absolute bottom-4 left-4 rounded-full bg-[#1E2F2A]/85 backdrop-blur-sm border border-[#B9D9CC]/40 px-3.5 py-1 font-mono text-[10px] text-[#DCEBDD]">
                  FIELD_VERIFIED · Shevaroy Foothills Watershed Check Dam, Tamil Nadu (Wikimedia CC BY-SA 4.0)
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SCENE 09 — IMPACT AND FUTURE */}
      <section className="relative bg-[#344B45] text-[#F5F8F2] py-20 sm:py-28 px-4 sm:px-8 overflow-hidden">
        <img
          src="/media/hero-water-aerial.jpg"
          alt="Monsoon water ripples texture"
          className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
          loading="lazy"
        />
        <div className="relative z-10 mx-auto max-w-[1280px] space-y-12">
          <div className="max-w-3xl space-y-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#E9B94D]">
              Scene 09 · Measured Platform Registry
            </span>
            <h2 className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.03]">
              Restoring water. Reconnecting generations.
            </h2>
            <p className="text-sm sm:text-base text-[#DCEBDD] leading-relaxed">
              Every figure below is computed directly from PostgreSQL/PostGIS spatial records,
              Element84 STAC scenes, and hydrological SCS-CN parameters—or explicitly marked pending
              until field survey arrives.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="rounded-card bg-[#1E2F2A]/75 border border-[#B9D9CC]/30 p-6 space-y-2">
              <span className="inline-block rounded-full bg-[#398B78]/35 px-2.5 py-0.5 font-mono text-[10px] text-[#DCEBDD]">
                OBSERVED_SATELLITE / OSM
              </span>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#B9D9CC]">
                Traditional Structures Indexed
              </p>
              <p className="font-serif text-4xl font-semibold text-[#F5F8F2]">
                <AnimatedCounter
                  value={agg && agg.totalStructures > 0 ? agg.totalStructures : null}
                  fallbackText="Pending Ingestion"
                />
              </p>
              <p className="font-mono text-[11px] text-[#DCEBDD]/80">
                Jaipur, Banaskantha &amp; Madurai pilot
              </p>
            </div>

            <div className="rounded-card bg-[#1E2F2A]/75 border border-[#B9D9CC]/30 p-6 space-y-2">
              <span className="inline-block rounded-full bg-[#E9B94D]/25 px-2.5 py-0.5 font-mono text-[10px] text-[#E9B94D]">
                MODELLED_ESTIMATE
              </span>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#B9D9CC]">
                Est. Annual Recharge Potential
              </p>
              <p className="font-serif text-4xl font-semibold text-[#F5F8F2]">
                <AnimatedCounter
                  value={
                    agg && agg.totalRechargeM3Yr > 0 ? Math.round(agg.totalRechargeM3Yr) : null
                  }
                  suffix=" m³/yr"
                  fallbackText="Pending Scan"
                />
              </p>
              <p className="font-mono text-[11px] text-[#DCEBDD]/80">
                SCS-CN + Terrarium D8 catchments
              </p>
            </div>

            <div className="rounded-card bg-[#1E2F2A]/75 border border-[#B9D9CC]/30 p-6 space-y-2">
              <span className="inline-block rounded-full bg-[#398B78]/35 px-2.5 py-0.5 font-mono text-[10px] text-[#DCEBDD]">
                FIELD_VERIFIED
              </span>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#B9D9CC]">
                Enriched &amp; Surveyed Sites
              </p>
              <p className="font-serif text-4xl font-semibold text-[#F5F8F2]">
                <AnimatedCounter
                  value={agg && agg.enrichedCount > 0 ? agg.enrichedCount : null}
                  fallbackText="Awaiting Survey"
                />
              </p>
              <p className="font-mono text-[11px] text-[#DCEBDD]/80">
                SoilGrids HSG + Sentinel-2 L2A
              </p>
            </div>

            <div className="rounded-card bg-[#1E2F2A]/75 border border-[#B9D9CC]/30 p-6 space-y-2">
              <span className="inline-block rounded-full bg-[#398B78]/35 px-2.5 py-0.5 font-mono text-[10px] text-[#DCEBDD]">
                MRV PROTOCOL
              </span>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#B9D9CC]">
                Mean Cohort Score / Rank
              </p>
              <p className="font-serif text-4xl font-semibold text-[#F5F8F2]">
                <AnimatedCounter
                  value={agg?.avgCompositeScore ? Math.round(agg.avgCompositeScore) : null}
                  suffix="/100"
                  fallbackText="Illustrative Baseline"
                />
              </p>
              <p className="font-mono text-[11px] text-[#DCEBDD]/80">
                Zero fabricated yield figures
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SCENE 10 — FINAL CALL TO ACTION & EDITORIAL FOOTER */}
      <section className="relative bg-[#1E2F2A] text-[#F5F8F2]">
        <div className="relative min-h-[72vh] flex items-center justify-center px-4 sm:px-8 py-24 overflow-hidden">
          <img
            src="/media/split-waterline.jpg"
            alt="Natural water surface reflections"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
            loading="lazy"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#1E2F2A] via-[#344B45]/65 to-[#1E2F2A]/85"
          />
          <div className="relative z-10 mx-auto max-w-3xl text-center space-y-6">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#E9B94D]">
              Scene 10 · Begin Restoration Intelligence
            </span>
            <h2 className="font-serif font-semibold text-4xl sm:text-6xl leading-[1.02]">
              The future of water begins with what we choose to restore today.
            </h2>
            <p className="text-base text-[#DCEBDD] max-w-xl mx-auto leading-relaxed">
              Launch the Madurai geospatial explorer or join local field verification as an official
              planner or citizen steward.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Link
                href="/map"
                className="min-h-[48px] inline-flex items-center gap-2 rounded-full bg-[#E9B94D] text-[#1E2F2A] px-7 py-3 text-sm font-semibold hover:bg-[#f0c667] transition-colors"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>Explore the Platform</span>
              </Link>
              <Link
                href="/citizen"
                className="min-h-[48px] inline-flex items-center gap-2 rounded-full border border-[#DCEBDD]/50 bg-[#344B45]/75 px-7 py-3 text-sm font-medium text-[#F5F8F2] hover:bg-[#398B78] transition-colors"
              >
                <span>Join the Mission</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* Full Attribution Documentary Footer */}
        <footer className="relative overflow-hidden bg-[#294C40] border-t border-[#D7B66C]/25 px-4 sm:px-8 py-12 text-[#F4EBD8]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 top-1/2 -translate-y-1/2 opacity-[0.07]"
          >
            <JaldrishtiEmblem variant="mono-light" size={140} />
          </div>
          <div className="relative z-10 mx-auto max-w-[1280px] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="space-y-2 max-w-xl">
              <div className="flex items-center gap-2.5">
                <JaldrishtiEmblem variant="mono-light" size={28} />
                <span className="font-serif text-xl font-semibold uppercase tracking-[0.14em] text-[#F4EBD8]">
                  JALDRISHTI · Hydro-MRV India
                </span>
              </div>
              <p className="text-xs text-[#DCEBDD]/85 leading-relaxed">
                Scientific &amp; Map Attribution: © OpenStreetMap contributors · Copernicus
                Sentinel data (ESA) · JRC Global Surface Water (EC) · WWF HydroSHEDS · NASA POWER
                Agroclimatology · ISRIC SoilGrids v2 · Esri World Imagery.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 font-mono text-xs">
              <Link href="/map" className="hover:text-[#E9B94D] transition-colors">
                Madurai GIS
              </Link>
              <Link href="/detection" className="hover:text-[#E9B94D] transition-colors">
                District Scan
              </Link>
              <Link href="/pipeline" className="hover:text-[#E9B94D] transition-colors">
                Budget Optimizer
              </Link>
              <Link href="/citizen" className="hover:text-[#E9B94D] transition-colors">
                Citizen Portal
              </Link>
              <Link href="/validate" className="hover:text-[#E9B94D] transition-colors">
                MRV Verify
              </Link>
              <Link href="/login" className="inline-flex items-center gap-1 text-[#E9B94D]">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                Operator Login
              </Link>
            </div>
          </div>
        </footer>
      </section>
    </>
  );
}
