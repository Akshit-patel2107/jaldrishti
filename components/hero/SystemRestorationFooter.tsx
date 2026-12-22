"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, Users } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { JaldrishtiBrandLockup, JaldrishtiEmblem } from "@/components/brand/JaldrishtiEmblem";
import { AnimatedCounter } from "@/components/data/AnimatedCounter";
import { Reveal } from "@/components/hero/Reveal";
import type { MapWaterBodyItem } from "@/components/map/MapExplorer";

const MaduraiCascadeMiniMap = dynamic(
  () => import("./MaduraiCascadeMiniMap").then((m) => m.MaduraiCascadeMiniMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[460px] sm:h-[540px] lg:h-[580px] rounded-panel bg-[#EDF4EC] border border-[#B9D9CC] flex items-center justify-center font-mono text-xs text-[#465850]">
        Loading Madurai cascade map layers...
      </div>
    ),
  }
);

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
  const mapTriggerRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef<HTMLDivElement | null>(null);
  const [shouldLoadMap, setShouldLoadMap] = useState(false);
  const reduced = useReducedMotion();

  const { scrollYProgress: closingScroll } = useScroll({
    target: closingRef,
    offset: ["start end", "end start"],
  });
  const closingImgScale = useTransform(closingScroll, [0, 1], [1.0, 1.08]);

  useEffect(() => {
    const el = mapTriggerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldLoadMap(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoadMap(true);
          observer.disconnect();
        }
      },
      { rootMargin: "350px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const agg = overview?.aggregates;

  return (
    <>
      {/* INTERACTIVE CASCADE SYSTEM MAP (DEFERRED UNTIL NEAR VIEWPORT) */}
      <section
        id="cascade"
        aria-labelledby="cascade-heading"
        className="bg-[#F5F8F2] text-[#1E2F2A] py-16 sm:py-24 px-4 sm:px-6 lg:px-8 border-b border-[#B9D9CC]"
      >
        <div className="mx-auto max-w-[1280px] space-y-8">
          <Reveal>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#276B5B]">
                  Basin Connectivity · Madurai Pilot
                </span>
                <h2
                  id="cascade-heading"
                  className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04]"
                >
                  Every kanmai feeds the next across the watershed.
                </h2>
              </div>
              <Link
                href="/map"
                className="min-h-[48px] inline-flex items-center gap-2 rounded-full bg-[#344B45] text-[#F5F8F2] px-6 py-3 text-sm font-semibold hover:bg-[#398B78] transition-colors shrink-0 self-start lg:self-auto"
              >
                <span>Open Full 3D &amp; 2D Explorer</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>

          <div ref={mapTriggerRef} className="min-h-[460px] sm:min-h-[540px] lg:min-h-[580px]">
            {shouldLoadMap ? (
              <MaduraiCascadeMiniMap items={maduraiItems} />
            ) : (
              <div className="w-full h-[460px] sm:h-[540px] lg:h-[580px] rounded-panel bg-[#EDF4EC] border border-[#B9D9CC] flex flex-col items-center justify-center gap-2 p-6 text-center">
                <p className="font-mono text-xs uppercase tracking-wider text-[#294C40]">
                  Madurai Vaigai Cascade Interactive Map
                </p>
                <p className="text-xs text-[#465850]">
                  Loads automatically as this section enters view.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* CALM COMMUNITY STEWARDSHIP & MEASURED REGISTRY */}
      <section
        id="stewardship"
        aria-labelledby="stewardship-heading"
        className="bg-[#FFFFFF] text-[#1E2F2A] py-16 sm:py-24 px-4 sm:px-6 lg:px-8 border-b border-[#B9D9CC]"
      >
        <div className="mx-auto max-w-[1280px] space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <Reveal className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#276B5B]">
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                Community Ground Truth
              </span>
              <h2
                id="stewardship-heading"
                className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04]"
              >
                Satellites surface alerts. Local stewards confirm reality.
              </h2>
              <p className="text-base text-[#465850] leading-relaxed">
                Residents, farmers, and field validators log GPS-anchored inspections with hashed
                photographs, link civic complaints directly to affected kanmais, and audit works
                until monsoon storage returns.
              </p>
              <div className="pt-2">
                <Link
                  href="/citizen"
                  className="min-h-[48px] inline-flex items-center gap-2 rounded-full border border-[#344B45] bg-[#EDF4EC] text-[#1E2F2A] px-6 py-3 text-sm font-semibold hover:bg-[#344B45] hover:text-[#F5F8F2] transition-colors"
                >
                  <span>Open Citizen Stewardship Portal</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </Reveal>

            <div className="lg:col-span-6">
              <Reveal direction="right">
                <figure className="group rounded-panel overflow-hidden border border-[#B9D9CC] shadow-[0_18px_44px_rgba(30,47,42,0.08)] bg-[#344B45]">
                  <div className="relative aspect-[16/10] w-full overflow-hidden">
                    <Image
                      src="/media/community-survey.jpg"
                      alt="Field observer inspecting water flowing over a masonry check dam in Tamil Nadu"
                      fill
                      sizes="(max-width: 1024px) 100vw, 620px"
                      quality={82}
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  </div>
                  <figcaption className="px-4 py-2.5 bg-[#EDF4EC] border-t border-[#B9D9CC] font-mono text-[11px] text-[#465850]">
                    Field photograph: Check dam in Shevaroy foothills, Tamil Nadu (Monishasakthi96 · CC BY-SA 4.0)
                  </figcaption>
                </figure>
              </Reveal>
            </div>
          </div>

          {/* Live Platform Registry Strip (Transparent Provenance) */}
          <div className="rounded-panel bg-[#344B45] text-[#F5F8F2] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#B9D9CC]/20 pb-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E9B94D]">
                  Platform Registry Telemetry
                </p>
                <p className="text-xs sm:text-sm text-[#DCEBDD] mt-1">
                  Aggregated directly from PostgreSQL/PostGIS spatial tables and scoring snapshots.
                </p>
              </div>
              <Link
                href="/pipeline"
                className="min-h-[44px] inline-flex items-center gap-1.5 font-mono text-xs text-[#E9B94D] hover:text-[#F5F8F2] transition-colors"
              >
                <span>Budget Optimizer Pipeline</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <motion.div
                initial={reduced ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: 0 }}
                className="rounded-card bg-[#1E2F2A]/85 border border-[#B9D9CC]/25 p-5 space-y-1.5 hover:border-[#E9B94D]/45 transition-colors"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#E9B94D]">
                  OBSERVED_OSM · REGISTRY
                </p>
                <p className="font-serif text-3xl sm:text-4xl font-semibold text-[#F5F8F2]">
                  <AnimatedCounter
                    value={agg && agg.totalStructures > 0 ? agg.totalStructures : null}
                    fallbackText="Pending Sync"
                  />
                </p>
                <p className="text-xs text-[#DCEBDD]">Structures indexed in pilot districts</p>
              </motion.div>

              <motion.div
                initial={reduced ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: 0.08 }}
                className="rounded-card bg-[#1E2F2A]/85 border border-[#B9D9CC]/25 p-5 space-y-1.5 hover:border-[#E9B94D]/45 transition-colors"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#E9B94D]">
                  MODELLED_ESTIMATE · SCS-CN
                </p>
                <p className="font-serif text-3xl sm:text-4xl font-semibold text-[#F5F8F2]">
                  <AnimatedCounter
                    value={
                      agg && agg.totalRechargeM3Yr > 0 ? Math.round(agg.totalRechargeM3Yr) : null
                    }
                    suffix=" m³/yr"
                    fallbackText="Pending Scan"
                  />
                </p>
                <p className="text-xs text-[#DCEBDD]">Estimated annual recharge capacity</p>
              </motion.div>

              <motion.div
                initial={reduced ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: 0.16 }}
                className="rounded-card bg-[#1E2F2A]/85 border border-[#B9D9CC]/25 p-5 space-y-1.5 hover:border-[#E9B94D]/45 transition-colors"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#E9B94D]">
                  OBSERVED_SATELLITE · STAC
                </p>
                <p className="font-serif text-3xl sm:text-4xl font-semibold text-[#F5F8F2]">
                  <AnimatedCounter
                    value={agg && agg.enrichedCount > 0 ? agg.enrichedCount : null}
                    fallbackText="Awaiting Enrich"
                  />
                </p>
                <p className="text-xs text-[#DCEBDD]">Sites enriched with climate &amp; S2 data</p>
              </motion.div>

              <motion.div
                initial={reduced ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: 0.24 }}
                className="rounded-card bg-[#1E2F2A]/85 border border-[#B9D9CC]/25 p-5 space-y-1.5 hover:border-[#E9B94D]/45 transition-colors"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#E9B94D]">
                  MODELLED_RANKING · COHORT
                </p>
                <p className="font-serif text-3xl sm:text-4xl font-semibold text-[#F5F8F2]">
                  <AnimatedCounter
                    value={agg?.avgCompositeScore ? Math.round(agg.avgCompositeScore) : null}
                    suffix="/100"
                    fallbackText="Pending Scores"
                  />
                </p>
                <p className="text-xs text-[#DCEBDD]">Mean composite priority score</p>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* PURPOSEFUL FINAL CTA + TRANSPARENT SOURCES FOOTER */}
      <section aria-labelledby="closing-cta-heading" className="bg-[#1E2F2A] text-[#F5F8F2]">
        <div
          ref={closingRef}
          className="relative py-20 sm:py-28 px-4 sm:px-6 lg:px-8 overflow-hidden"
        >
          <motion.div
            style={reduced ? undefined : { scale: closingImgScale }}
            className="absolute inset-0 pointer-events-none will-change-transform"
          >
            <Image
              src="/media/stepwell-baoli.jpg"
              alt="Symmetric stepped stone tiers of Chand Baori stepwell in Abhaneri, Rajasthan"
              fill
              sizes="100vw"
              quality={72}
              className="object-cover object-center opacity-25"
            />
          </motion.div>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#1E2F2A] via-[#1E2F2A]/75 to-[#1E2F2A]/90"
          />

          <div className="relative z-10 mx-auto max-w-3xl text-center space-y-6">
            <h2
              id="closing-cta-heading"
              className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04]"
            >
              Traditional water bodies deserve more than documentation. They deserve a restoration
              pathway.
            </h2>
            <p className="text-base text-[#DCEBDD] max-w-xl mx-auto leading-relaxed">
              Inspect mapped basins in Madurai, review hydrological cost rankings, or file grounded
              community field reports.
            </p>
            <div className="pt-2">
              <Link
                href="/map"
                className="min-h-[48px] inline-flex items-center gap-2.5 rounded-full bg-[#E9B94D] text-[#1E2F2A] font-semibold text-sm sm:text-base px-8 py-3.5 shadow-lg hover:bg-[#f0c667] transition-colors"
              >
                <span>Explore JALDRISHTI</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        <footer className="relative overflow-hidden bg-[#294C40] border-t border-[#D7B66C]/30 px-4 sm:px-6 lg:px-8 py-12 text-[#F4EBD8]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 top-1/2 -translate-y-1/2 opacity-[0.06]"
          >
            <JaldrishtiEmblem variant="mono-light" size={140} />
          </div>

          <div className="relative z-10 mx-auto max-w-[1280px] space-y-8">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
              <div className="space-y-2.5 max-w-xl">
                <JaldrishtiBrandLockup tone="light" emblemVariant="mono-light" size={30} />
                <p className="text-sm text-[#E6F0E6] leading-relaxed">
                  Geospatial hydrological intelligence and participatory monitoring platform for
                  India&apos;s traditional water heritage.
                </p>
              </div>

              <nav aria-label="Footer Platform Links" className="flex flex-wrap items-center gap-4 font-mono text-xs">
                <Link href="/map" className="hover:text-[#E9B94D] transition-colors py-1">
                  Map Explorer
                </Link>
                <Link href="/detection" className="hover:text-[#E9B94D] transition-colors py-1">
                  District Scan
                </Link>
                <Link href="/pipeline" className="hover:text-[#E9B94D] transition-colors py-1">
                  Budget Pipeline
                </Link>
                <Link href="/validate" className="hover:text-[#E9B94D] transition-colors py-1">
                  MRV Validate
                </Link>
                <Link href="/citizen" className="hover:text-[#E9B94D] transition-colors py-1">
                  Citizen Portal
                </Link>
                <Link href="/login" className="text-[#E9B94D] hover:underline py-1">
                  Operator Sign In
                </Link>
              </nav>
            </div>

            <div className="border-t border-[#F4EBD8]/15 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs text-[#DCEBDD] leading-relaxed">
              <p className="lg:col-span-9">
                <strong className="text-[#F4EBD8]">Data &amp; Imagery Attribution:</strong> Map
                inventories © OpenStreetMap contributors · Optical scenes Copernicus Sentinel-2 L2A
                (ESA via Element84 STAC) · Surface water history EC JRC Global Surface Water · Terrain
                catchments WWF HydroSHEDS &amp; AWS Terrain Tiles · Climate NASA POWER · Soil ISRIC
                SoilGrids v2 · Reference basemaps Esri / Maxar / Earthstar Geographics · Documentary
                photography by Wikimedia Commons contributors (CC BY-SA / CC BY). Inclusion of open
                public datasets does not imply institutional endorsement.
              </p>
              <p className="lg:col-span-3 lg:text-right font-mono text-[11px] text-[#F4EBD8]">
                © 2026 JALDRISHTI Project · Open Research &amp; Planning Preview
              </p>
            </div>
          </div>
        </footer>
      </section>
    </>
  );
}
