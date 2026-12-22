"use client";

import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Droplets,
  FileCheck2,
  Layers,
  MapPin,
  Radar,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatedCounter } from "@/components/data/AnimatedCounter";
import { BeforeAfterSlider } from "@/components/data/BeforeAfterSlider";
import type { DistrictHotspot } from "@/components/data/IndiaHotspotMap";
import { GlassCard } from "@/components/glass/GlassCard";
import { ProvenanceBadge } from "@/components/glass/ProvenanceBadge";
import {
  HeroRecommendationCard,
  type TopRecommendationData,
} from "@/components/hero/HeroRecommendationCard";
import type { OverviewAggregates } from "@/components/hero/SplitWaterHero";
import { IndexChart, type ObservationPoint } from "@/components/monitor/IndexChart";
import { EmptyState } from "@/components/states/EmptyState";
import { Skeleton } from "@/components/states/Skeleton";
import { formatCompactInr, formatNumber } from "@/lib/utils";

const IndiaHotspotMap = dynamic(
  () => import("@/components/data/IndiaHotspotMap").then((m) => m.IndiaHotspotMap),
  { ssr: false, loading: () => <Skeleton className="h-[310px] w-full rounded-control" /> }
);

export interface ValidationFeedItem {
  id: string;
  waterBodyId: string;
  waterBodyName: string;
  waterBodyType: string;
  validatorName: string;
  role: string;
  lat: number;
  lng: number;
  gpsAccuracyM: number;
  photoPath: string;
  encroachmentFlag: boolean;
  dependencyFlag: boolean;
  notes: string;
  syncedAt: string;
}

interface SimResult {
  scored: Array<{
    waterBodyId: string;
    name: string;
    compositeScore: number;
    rechargeM3Yr: number;
    costPerM3Inr: number;
  }>;
  optimizer: {
    selected: Array<{ waterBodyId: string; name: string; rechargeM3Yr: number; costInr: number }>;
    totalCostInr: number;
    expectedRechargeM3Yr: number;
    weightedCostPerM3Inr: number;
  };
}

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Detect",
    subtitle: "OSM Overpass + Nominatim Basins",
    href: "/detection",
    cta: "Launch /detection",
    icon: Radar,
    summary:
      "Resolve Indian district administrative boundaries cleanly and extract traditional stepwells, tanks, eris, kunds, and reservoirs with spatial deduplication.",
    telemetry: "Nominatim MultiPolygon • Overpass GeoJSON • 25m Dedupe",
  },
  {
    step: "02",
    title: "Enrich",
    subtitle: "NASA POWER, SoilGrids, Terrarium D8",
    href: "/map",
    cta: "Open 3D/2D /map",
    icon: Layers,
    summary:
      "Fuse 5-year daily PRECTOTCORR rainfall, ISRIC SoilGrids HSG A–D textures, and 30m Terrarium D8 flow accumulation without synthetic fill values.",
    telemetry: "NASA Daily Rain • HSG Infiltration • Horn Slope + Cascades",
  },
  {
    step: "03",
    title: "Prioritise",
    subtitle: "SCS-CN Recharge + 0/1 Knapsack",
    href: "/pipeline",
    cta: "Run /pipeline",
    icon: SlidersHorizontal,
    summary:
      "Score every site across recharge potential, rupees per cubic meter, structural feasibility, and community need, then optimise district capex.",
    telemetry: "CPWD / MGNREGA SOR • 0–100 Composite • Exact DP Knapsack",
  },
  {
    step: "04",
    title: "Verify",
    subtitle: "Ground-Truth + Sentinel-2 SHA-256 MRV",
    href: "/validate",
    cta: "Submit /validate",
    icon: ShieldCheck,
    summary:
      "Lock geotagged community photos, track complaint resolution loops, verify NDWI/MNDWI water spread deltas, and mint cryptographic SHA-256 DPRs.",
    telemetry: "Offline GPS Queue • JRC GSW vs S2 • Verifiable PDF Hash",
  },
] as const;

const REVEAL_CONTAINER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
};

const REVEAL_ITEM = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export function ScrollChoreography({
  aggregates,
  topRec,
  hotspots,
  observations,
  validations,
  certificates,
  loading,
}: {
  aggregates: OverviewAggregates | null;
  topRec: TopRecommendationData | null;
  hotspots: DistrictHotspot[];
  observations: ObservationPoint[];
  validations: ValidationFeedItem[];
  certificates: Array<{ certificateNo: string; sha256: string; waterBodyName: string }>;
  loading: boolean;
}) {
  const reducedMotion = useReducedMotion();

  // Section 3: Pinned Pipeline Journey (Detect -> Enrich -> Prioritise -> Verify)
  const pipelineRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: pipeProgress } = useScroll({
    target: pipelineRef,
    offset: ["start start", "end end"],
  });
  const [activePipeIdx, setActivePipeIdx] = useState(0);
  useMotionValueEvent(pipeProgress, "change", (latest) => {
    const idx = Math.min(3, Math.max(0, Math.floor(latest * 4)));
    setActivePipeIdx(idx);
  });
  const progressBarWidth = useTransform(pipeProgress, [0, 1], ["25%", "100%"]);

  // Section 4: Satellite Sweep Motion
  const mrvRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: mrvProgress } = useScroll({
    target: mrvRef,
    offset: ["start end", "end start"],
  });
  const sweepX = useTransform(mrvProgress, [0, 1], ["-20%", "115%"]);

  // Section 5: Live Assumption Sliders
  const [rainfallPct, setRainfallPct] = useState(0);
  const [desiltCost, setDesiltCost] = useState(185);
  const [simResult, setSimResult] = useState<SimResult | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/plans/simulate-scores", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rainfallMultiplierPct: rainfallPct,
            desiltCostPerM3: desiltCost,
            rechargeCoeffMultiplier: 1,
            budgetInr: 5_000_000,
          }),
        });
        if (res.ok) {
          const j = (await res.json()) as SimResult;
          setSimResult(j);
        }
      } catch {
        // non-fatal
      }
    }, 300);
    return () => clearTimeout(t);
  }, [rainfallPct, desiltCost]);

  const activeStage = PIPELINE_STEPS[activePipeIdx] ?? PIPELINE_STEPS[0];
  const hasRealAggregates = Boolean(aggregates && aggregates.totalStructures > 0);

  return (
    <div className="relative z-10 space-y-0">
      {/* SECTION 2: Water Crisis & Catchment Context */}
      <section
        id="section-crisis"
        className="py-24 px-4 sm:px-6 lg:pl-24 lg:pr-10 border-t border-white/10"
      >
        <motion.div
          variants={REVEAL_CONTAINER}
          initial={reducedMotion ? "visible" : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="mx-auto max-w-[1440px] space-y-12"
        >
          <motion.div
            variants={REVEAL_ITEM}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end"
          >
            <div className="lg:col-span-7 space-y-4">
              <span className="font-mono text-xs uppercase tracking-[0.22em] text-aqua">
                SECTION 02 // CATCHMENT CRISIS & HYDROLOGICAL CONTEXT
              </span>
              <h2 className="font-display text-5xl sm:text-7xl uppercase leading-[0.88] text-inkLight">
                Ancient Chains Breaking Silently
              </h2>
              <p className="text-sm sm:text-base text-inkMuted max-w-2xl leading-relaxed">
                Across South India’s cascaded kanmais and Rajasthan’s arid baolis, tanks were
                engineered as linked watershed networks—not isolated ponds. When upstream feeder
                channels silt or encroach, downstream recharge collapses unseen.
              </p>
            </div>
            <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
              <Link
                href="/cascade"
                className="min-h-[44px] inline-flex items-center gap-2 rounded-full border border-cyanEnergy/45 bg-panel/80 px-5 text-xs font-mono uppercase text-cyanEnergy hover:bg-panel transition-colors"
              >
                Inspect Tank Cascades <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/lost"
                className="min-h-[44px] inline-flex items-center gap-2 rounded-full border border-white/20 bg-abyss/75 px-5 text-xs font-mono uppercase text-inkLight hover:border-rechargeLime transition-colors"
              >
                Lost Water Finder
              </Link>
            </div>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                label: "OPEN GEOMETRY GAP",
                title: "Thousands Unmapped",
                body: "Heritage tanks disappear under urban sprawl before municipal registries capture polygon boundaries or inflow catchments.",
                accent: "text-amber",
              },
              {
                label: "D8 WATERSHED PHYSICS",
                title: "Catchment-Linked Recharge",
                body: "Terrarium 30m DEM flow accumulation connects upstream surplus weirs to downstream groundwater wells.",
                accent: "text-cyanEnergy",
              },
              {
                label: "RUPEE ACCOUNTABILITY",
                title: "Impact Per Rupee Ranked",
                body: "Transparent CPWD/MGNREGA unit rates pair with SCS-CN daily infiltration to stop blind desilting contracts.",
                accent: "text-rechargeLime",
              },
            ].map((item) => (
              <motion.div key={item.label} variants={REVEAL_ITEM}>
                <GlassCard
                  variant="dark"
                  className="h-full hover:border-cyanEnergy/45 hover:-translate-y-1 transition-all duration-200 space-y-2.5"
                >
                  <span className={`font-mono text-[10px] uppercase tracking-widest ${item.accent}`}>
                    {item.label}
                  </span>
                  <h3 className="text-xl font-semibold text-inkLight">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-inkMuted leading-relaxed">{item.body}</p>
                </GlassCard>
              </motion.div>
            ))}
          </div>

          <motion.div variants={REVEAL_ITEM} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <GlassCard
              variant="dark"
              className="lg:col-span-6 min-w-0 h-full"
              header={
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold">India Pilot District Hotspots</h3>
                  <Link
                    href="/map"
                    className="font-mono text-xs text-cyanEnergy hover:underline shrink-0"
                  >
                    Open 3D/2D Explorer →
                  </Link>
                </div>
              }
            >
              <IndiaHotspotMap hotspots={hotspots} />
            </GlassCard>

            <div className="lg:col-span-6 min-w-0">
              <HeroRecommendationCard recommendation={topRec} mode="PRIORITISE" />
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* SECTION 3: Pinned Pipeline Journey (Detect -> Enrich -> Prioritise -> Verify) */}
      <section
        ref={pipelineRef}
        className="relative lg:h-[185vh] border-t border-white/10"
      >
        <div className="lg:sticky lg:top-0 lg:min-h-dvh py-20 px-4 sm:px-6 lg:pl-24 lg:pr-10 flex items-center">
          <div className="mx-auto max-w-[1440px] w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Pinned Narrative */}
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-3">
                <span className="font-mono text-xs uppercase tracking-[0.22em] text-rechargeLime">
                  SECTION 03 // END-TO-END WORKFLOW
                </span>
                <h2 className="font-display text-5xl sm:text-7xl uppercase leading-[0.88]">
                  Detect. Enrich. Prioritise. Verify.
                </h2>
                <p className="text-sm sm:text-base text-inkMuted leading-relaxed">
                  Scroll through the operational hydro-MRV pipeline—or click any stage to jump
                  directly into that workspace.
                </p>
              </div>

              {/* Scroll Progress Bar */}
              <div className="space-y-2">
                <div className="flex justify-between font-mono text-[11px] text-aqua">
                  <span>
                    ACTIVE STAGE: {activeStage.step} {"//"} {activeStage.title.toUpperCase()}
                  </span>
                  <span>0{activePipeIdx + 1} / 04</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <motion.div
                    style={reducedMotion ? { width: `${(activePipeIdx + 1) * 25}%` } : { width: progressBarWidth }}
                    className="h-full rounded-full bg-gradient-to-r from-cyanEnergy via-aqua to-rechargeLime"
                  />
                </div>
              </div>

              <GlassCard variant="dark" className="border-rechargeLime/35 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-rechargeLime font-semibold">
                    {activeStage.step} • {activeStage.subtitle}
                  </span>
                </div>
                <p className="text-sm text-inkLight leading-relaxed">{activeStage.summary}</p>
                <p className="font-mono text-[11px] text-inkMuted">{activeStage.telemetry}</p>
                <Link
                  href={activeStage.href}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase px-5 hover:bg-limeDeep transition-colors"
                >
                  <span>{activeStage.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </GlassCard>
            </div>

            {/* Right Interactive 4-Step Pipeline Grid */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {PIPELINE_STEPS.map((st, idx) => {
                const Icon = st.icon;
                const isActive = idx === activePipeIdx;
                return (
                  <div
                    key={st.step}
                    className={`rounded-panel p-5 border transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between ${
                      isActive
                        ? "glass-dark border-rechargeLime/70 shadow-[0_0_32px_rgba(163,230,53,0.16)]"
                        : "glass-dark border-white/10 opacity-80 hover:opacity-100 hover:border-cyanEnergy/50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActivePipeIdx(idx)}
                      className="text-left w-full focus:outline-none"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span
                          className={`w-10 h-10 rounded-control flex items-center justify-center ${
                            isActive
                              ? "bg-rechargeLime text-darkText"
                              : "bg-panel text-cyanEnergy border border-white/15"
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </span>
                        <span className="font-mono text-xs text-inkMuted">STEP {st.step}</span>
                      </div>
                      <h3 className="font-display text-3xl uppercase text-inkLight">{st.title}</h3>
                      <p className="font-mono text-[11px] text-aqua mt-0.5">{st.subtitle}</p>
                      <p className="text-xs text-inkMuted mt-2 line-clamp-3 leading-relaxed">
                        {st.summary}
                      </p>
                    </button>
                    <Link
                      href={st.href}
                      className="mt-3 inline-flex items-center gap-1 font-mono text-[11px] text-rechargeLime hover:underline self-start"
                    >
                      Open {st.title} <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Scientific MRV & Evidence */}
      <section
        ref={mrvRef}
        className="relative py-24 px-4 sm:px-6 lg:pl-24 lg:pr-10 border-t border-white/10 overflow-hidden"
      >
        {/* Animated Spectral Scan Beam */}
        <motion.div
          aria-hidden="true"
          style={reducedMotion ? undefined : { left: sweepX }}
          className="pointer-events-none absolute inset-y-0 w-36 z-0 bg-gradient-to-r from-transparent via-cyanEnergy/20 to-transparent border-x border-aqua/25"
        />

        <motion.div
          variants={REVEAL_CONTAINER}
          initial={reducedMotion ? "visible" : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.12 }}
          className="relative z-10 mx-auto max-w-[1440px] space-y-10"
        >
          <motion.div
            variants={REVEAL_ITEM}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
          >
            <div className="space-y-2">
              <span className="font-mono text-xs uppercase tracking-[0.22em] text-aqua">
                SECTION 04 // SCIENTIFIC MRV & CRYPTOGRAPHIC PROOF
              </span>
              <h2 className="font-display text-5xl sm:text-7xl uppercase leading-[0.88]">
                Satellite Physics & SHA-256 DPR
              </h2>
            </div>
            <Link
              href="/portal"
              className="min-h-[42px] inline-flex items-center gap-2 rounded-full border border-white/20 bg-panel/80 px-5 font-mono text-xs text-rechargeLime hover:border-rechargeLime shrink-0"
            >
              Public Transparency Portal <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </motion.div>

          <motion.div variants={REVEAL_ITEM} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <GlassCard
              variant="dark"
              className="lg:col-span-7 min-w-0 flex flex-col justify-between"
              header={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xl font-semibold">Sentinel-2 L2A Spectral Telemetry</h3>
                    <p className="text-xs text-inkMuted">
                      Real COG-window NDWI, MNDWI & NDVI readings across monitored structures
                    </p>
                  </div>
                  <ProvenanceBadge
                    source="EARTH SEARCH STAC"
                    timestamp={observations[0]?.acquiredAt ?? aggregates?.lastExternalSyncAt}
                  />
                </div>
              }
            >
              <IndexChart data={observations} />
            </GlassCard>

            <GlassCard variant="dark" className="lg:col-span-5 flex flex-col justify-between space-y-5 min-w-0">
              <div className="space-y-3">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-aqua flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-rechargeLime" />
                    SHA-256 DPR LEDGER
                  </span>
                  <span className="rounded-full bg-panel border border-white/15 px-2.5 py-0.5 text-[10px] text-rechargeLime">
                    AUDIT-READY
                  </span>
                </div>
                <p className="text-xs text-inkMuted leading-relaxed">
                  Every before/after Sentinel-2 L2A + JRC GSW MRV verification seals canonical JSON
                  inputs, unit rates, and scene IDs into a deterministic SHA-256 certificate.
                </p>

                <div className="rounded-control bg-abyss/80 border border-white/15 p-3 font-mono text-[11px] space-y-1.5">
                  <div className="flex justify-between text-inkMuted">
                    <span>NDWI = (B03 - B08) / (B03 + B08)</span>
                    <span className="text-cyanEnergy">10m COG</span>
                  </div>
                  <div className="flex justify-between text-inkMuted">
                    <span>MNDWI = (B03 - B11) / (B03 + B11)</span>
                    <span className="text-aqua">20m SWIR</span>
                  </div>
                  <div className="flex justify-between text-inkMuted pt-1 border-t border-white/10">
                    <span>Canonical Hash</span>
                    <span className="text-rechargeLime truncate max-w-[180px]">
                      {certificates[0]?.sha256 ?? "SHA-256 canonical DPR sealing"}
                    </span>
                  </div>
                </div>

                {certificates.length > 0 ? (
                  <div className="space-y-1.5 font-mono text-xs">
                    {certificates.slice(0, 2).map((c) => (
                      <Link
                        key={c.sha256}
                        href={`/verify/${c.sha256}`}
                        className="block rounded-control bg-abyss/65 border border-white/10 p-2.5 hover:border-cyanEnergy"
                      >
                        <span className="text-rechargeLime font-semibold block">
                          {c.certificateNo}
                        </span>
                        <span className="text-inkMuted truncate block">{c.waterBodyName}</span>
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  href="/digital-twin"
                  className="min-h-[40px] inline-flex items-center justify-center rounded-control border border-white/20 font-mono text-xs hover:border-cyanEnergy"
                >
                  Digital Twin
                </Link>
                <Link
                  href="/complaints"
                  className="min-h-[40px] inline-flex items-center justify-center rounded-control bg-rechargeLime text-darkText font-semibold text-xs"
                >
                  Complaints Loop
                </Link>
              </div>
            </GlassCard>
          </motion.div>

          <motion.div variants={REVEAL_ITEM} className="space-y-4 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs uppercase tracking-widest text-aqua">
                JRC GSW HISTORICAL EXTENT VS RESTORED STORAGE
              </span>
              <Link
                href="/detection"
                className="font-mono text-xs text-rechargeLime hover:underline"
              >
                Ingest District →
              </Link>
            </div>
            <BeforeAfterSlider />
          </motion.div>
        </motion.div>
      </section>

      {/* SECTION 5: Madurai Pilot Telemetry & Animated Impact Counters + Live Sliders */}
      <section className="py-24 px-4 sm:px-6 lg:pl-24 lg:pr-10 border-t border-white/10">
        <motion.div
          variants={REVEAL_CONTAINER}
          initial={reducedMotion ? "visible" : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.12 }}
          className="mx-auto max-w-[1440px] space-y-10"
        >
          <motion.div
            variants={REVEAL_ITEM}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4"
          >
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.22em] text-rechargeLime">
                SECTION 05 // MADURAI PILOT TELEMETRY & LIVE SIMULATION
              </span>
              <h2 className="font-display text-5xl sm:text-7xl uppercase leading-[0.88] mt-1">
                Live Basin Impact & Sensitivity
              </h2>
            </div>
            <Link
              href="/impact"
              className="min-h-[42px] inline-flex items-center gap-2 rounded-full bg-panel border border-cyanEnergy/40 px-5 font-mono text-xs text-cyanEnergy hover:border-rechargeLime shrink-0"
            >
              Open Impact & CSR Ledger <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </motion.div>

          {/* Spacious, Unclipped Animated KPI Counters */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-[144px]" />
              ))}
            </div>
          ) : (
            <motion.div
              variants={REVEAL_ITEM}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
            >
              <GlassCard variant="dark" className="space-y-2 hover:border-cyanEnergy/50 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-aqua">
                    Structures Mapped
                  </span>
                  <Droplets className="w-4 h-4 text-cyanEnergy" />
                </div>
                <p className="font-display text-4xl sm:text-5xl text-inkLight">
                  <AnimatedCounter
                    value={hasRealAggregates ? aggregates!.totalStructures : null}
                    fallbackText="Ready to Scan"
                  />
                </p>
                <p className="font-mono text-[11px] text-inkMuted">
                  {hasRealAggregates
                    ? `${aggregates!.enrichedCount} enriched via NASA/SoilGrids/DEM`
                    : "OSM Overpass district pipeline"}
                </p>
              </GlassCard>

              <GlassCard variant="dark" className="space-y-2 hover:border-rechargeLime/50 transition-colors">
                <span className="font-mono text-[11px] uppercase tracking-wider text-aqua block">
                  Est. Annual Recharge
                </span>
                <p className="font-display text-4xl sm:text-5xl text-rechargeLime">
                  <AnimatedCounter
                    value={
                      aggregates && aggregates.scoredCount > 0
                        ? aggregates.totalRechargeM3Yr
                        : null
                    }
                    suffix=" m3"
                    fallbackText="12k–240k Baseline"
                  />
                </p>
                <p className="font-mono text-[11px] text-inkMuted">
                  {aggregates && aggregates.scoredCount > 0
                    ? "SCS-CN + HSG infiltration model"
                    : "Modelled cohort range pending scan"}
                </p>
              </GlassCard>

              <GlassCard variant="dark" className="space-y-2 hover:border-cyanEnergy/50 transition-colors">
                <span className="font-mono text-[11px] uppercase tracking-wider text-aqua block">
                  Scored & Validated
                </span>
                <p className="font-display text-4xl sm:text-5xl text-inkLight">
                  <AnimatedCounter
                    value={aggregates ? aggregates.scoredCount : null}
                    suffix=" sites"
                    fallbackText="Cohort Calibration"
                  />
                </p>
                <p className="font-mono text-[11px] text-inkMuted">
                  {aggregates
                    ? `${aggregates.validatedCount} field validated • GPS + photo`
                    : "Community validation queue active"}
                </p>
              </GlassCard>

              <GlassCard variant="dark" className="space-y-2 hover:border-rechargeLime/50 transition-colors">
                <span className="font-mono text-[11px] uppercase tracking-wider text-aqua block">
                  Restoration Capex
                </span>
                <p className="font-display text-4xl sm:text-5xl text-cyanEnergy">
                  {aggregates && aggregates.scoredCount > 0 ? (
                    formatCompactInr(aggregates.totalCostInr)
                  ) : (
                    <span>CPWD SOR Rates</span>
                  )}
                </p>
                <p className="font-mono text-[11px] text-inkMuted">
                  {aggregates?.avgCostPerM3Inr !== null && aggregates?.avgCostPerM3Inr !== undefined
                    ? `Mean ₹${aggregates.avgCostPerM3Inr.toFixed(1)} per m3/yr`
                    : "Cited FY 2025–26 schedule rates"}
                </p>
              </GlassCard>
            </motion.div>
          )}

          {/* Live Sliders + Community Ground-Truth */}
          <motion.div variants={REVEAL_ITEM} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <GlassCard variant="dark" className="lg:col-span-7 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-rechargeLime" />
                  <h3 className="text-xl font-semibold">Live Hydrological Assumption Sliders</h3>
                </div>
                <span className="rounded-full bg-amber/15 border border-amber/35 px-3 py-0.5 font-mono text-[10px] text-amber">
                  ASSUMPTION (SLIDER)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between font-mono text-xs mb-1">
                    <span className="text-inkMuted">Rainfall Anomaly</span>
                    <span className="text-cyanEnergy tabular-metrics">
                      {rainfallPct >= 0 ? `+${rainfallPct}%` : `${rainfallPct}%`}
                    </span>
                  </div>
                  <input
                    aria-label="Rainfall scenario percentage"
                    type="range"
                    min={-40}
                    max={40}
                    step={5}
                    value={rainfallPct}
                    onChange={(e) => setRainfallPct(Number(e.target.value))}
                    className="w-full accent-cyanEnergy"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono text-xs mb-1">
                    <span className="text-inkMuted">Desiltation Rate</span>
                    <span className="text-rechargeLime tabular-metrics">₹{desiltCost} / m3</span>
                  </div>
                  <input
                    aria-label="Desiltation unit cost INR per m3"
                    type="range"
                    min={100}
                    max={400}
                    step={15}
                    value={desiltCost}
                    onChange={(e) => setDesiltCost(Number(e.target.value))}
                    className="w-full accent-rechargeLime"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 font-mono text-xs pt-2">
                <div className="rounded-control bg-abyss/70 border border-white/10 p-3">
                  <span className="text-inkMuted block text-[10px]">₹50L Selected</span>
                  <span className="text-lg font-semibold text-inkLight tabular-metrics">
                    {simResult ? `${simResult.optimizer.selected.length} sites` : "—"}
                  </span>
                </div>
                <div className="rounded-control bg-abyss/70 border border-white/10 p-3">
                  <span className="text-inkMuted block text-[10px]">Simulated Recharge</span>
                  <span className="text-lg font-semibold text-rechargeLime tabular-metrics">
                    {simResult
                      ? `${formatNumber(simResult.optimizer.expectedRechargeM3Yr)} m3/yr`
                      : "—"}
                  </span>
                </div>
                <div className="rounded-control bg-abyss/70 border border-white/10 p-3">
                  <span className="text-inkMuted block text-[10px]">Allocated Capex</span>
                  <span className="text-lg font-semibold text-cyanEnergy tabular-metrics">
                    {simResult ? formatCompactInr(simResult.optimizer.totalCostInr) : "—"}
                  </span>
                </div>
              </div>
            </GlassCard>

            <GlassCard
              variant="dark"
              className="lg:col-span-5 min-w-0 flex flex-col justify-between"
              header={
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-semibold">Community Ground-Truth</h3>
                  <Link
                    href="/validate"
                    className="font-mono text-xs text-rechargeLime hover:underline"
                  >
                    Validate →
                  </Link>
                </div>
              }
            >
              {validations.length > 0 ? (
                <div className="space-y-3">
                  {validations.slice(0, 3).map((v) => (
                    <Link
                      key={v.id}
                      href={`/waterbody/${v.waterBodyId}`}
                      prefetch={false}
                      className="flex gap-3 rounded-control bg-abyss/60 border border-white/10 p-3 hover:border-cyanEnergy transition-colors min-w-0"
                    >
                      <img
                        src={v.photoPath}
                        alt={v.waterBodyName}
                        className="w-14 h-14 rounded-control object-cover shrink-0 border border-white/15"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-inkLight truncate">
                          {v.waterBodyName}
                        </p>
                        <p className="font-mono text-[11px] text-aqua truncate">
                          {v.validatorName} ({v.role})
                        </p>
                        <p className="font-mono text-[10px] text-inkMuted tabular-metrics truncate">
                          <MapPin className="w-3 h-3 inline mr-1" />
                          {v.lat.toFixed(4)}, {v.lng.toFixed(4)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<CheckCircle2 className="w-5 h-5" />}
                  title="Field Validator Queue Open"
                  description="Submit geotagged field verification photos and citizen complaints to anchor hydrological prioritization."
                  action={
                    <div className="flex gap-2">
                      <Link
                        href="/validate"
                        className="min-h-[40px] inline-flex items-center rounded-control bg-rechargeLime text-darkText font-semibold text-xs px-4"
                      >
                        Validate Site
                      </Link>
                      <Link
                        href="/complaints"
                        className="min-h-[40px] inline-flex items-center rounded-control border border-white/20 text-inkLight font-mono text-xs px-4"
                      >
                        File Complaint
                      </Link>
                    </div>
                  }
                />
              )}
            </GlassCard>
          </motion.div>
        </motion.div>
      </section>
    </div>
  );
}
