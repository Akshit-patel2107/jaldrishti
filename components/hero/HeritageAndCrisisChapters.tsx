"use client";

import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Eye, MapPin, Satellite, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import { BeforeAfterSlider } from "@/components/data/BeforeAfterSlider";
import { Reveal } from "@/components/hero/Reveal";
import { WorkedExampleSection, type HomepageWaterBodyItem } from "@/components/hero/WorkedExampleSection";
import { formatCompactInr, formatNumber } from "@/lib/utils";

const HERITAGE_PLATES = [
  {
    code: "01 / VAV",
    title: "Rani ki Vav",
    region: "Patan, Gujarat · 11th Century",
    role: "Subterranean multi-storey stepwell designed to tap alluvial aquifers through prolonged dry years.",
    image: "/media/rani-ki-vav.jpg",
    attribution: "Azaz.sayyad · Wikimedia Commons (CC BY-SA 3.0)",
    aspect: "portrait",
  },
  {
    code: "02 / BAOLI",
    title: "Chand Baori",
    region: "Abhaneri, Rajasthan · 9th Century",
    role: "Stepped basalt amphitheatre slowing evaporation while harvesting episodic desert runoff.",
    image: "/media/stepwell-baoli.jpg",
    attribution: "Daniel Villafruela · Wikimedia Commons (CC BY-SA 3.0)",
    aspect: "square",
  },
  {
    code: "03 / KUND",
    title: "Surya Kund",
    region: "Modhera, Gujarat · 1026 CE",
    role: "Geometrically stepped stone tank combining monsoon retention with perimeter percolation.",
    image: "/media/modhera-kund.jpg",
    attribution: "Bernard Gagnon · Wikimedia Commons (CC BY-SA 3.0)",
    aspect: "landscape",
  },
  {
    code: "04 / ERI",
    title: "Vandiyur Teppakulam",
    region: "Madurai, Tamil Nadu · Vaigai Basin",
    role: "Granite-lined tank historically fed by diversion channels connecting Madurai's urban cascade.",
    image: "/media/madurai-degraded-eri.jpg",
    attribution: "Wikimedia Commons contributor (CC BY-SA 3.0)",
    aspect: "landscape",
  },
  {
    code: "05 / JOHAD",
    title: "Gramin Johad Bund",
    region: "Semi-Arid Rajasthan",
    role: "Community-built earthen check embankment holding monsoon sheet flow to recharge nearby wells.",
    image: "/media/johad-rajasthan.jpg",
    attribution: "LRBurdak · Wikimedia Commons (CC BY 2.5)",
    aspect: "landscape",
  },
] as const;

export interface OverviewSummarySubset {
  topRecommendation: {
    waterBodyId: string;
    name: string;
    type: string;
    districtName: string;
    state: string;
    lat: number;
    lng: number;
    areaM2: number;
    rechargeM3Yr: number;
    costInr: number;
    costPerM3Inr: number;
    compositeScore: number;
  } | null;
  latestObservations: Array<{
    id: string;
    sceneId: string;
    acquiredAt: string;
    cloudCoverPct: number;
    ndwiMean: number;
    waterSpreadM2: number;
    waterBody?: { name: string };
  }>;
}

const ANALYSIS_STATES = [
  {
    step: "01",
    title: "Raw Sentinel-2 L2A Tile",
    tag: "OBSERVED_SATELLITE",
    summary:
      "10-meter multi-spectral bands (Green B03, Red B04, NIR B08, SWIR B11) queried via Element84 Earth Search STAC below 30% cloud threshold.",
    overlayStyle: "none",
  },
  {
    step: "02",
    title: "MNDWI Water-Spread Mask",
    tag: "OBSERVED_SATELLITE",
    summary:
      "Spectral water indices separate standing monsoon inundation from exposed silt and invasive vegetation along OSM tank footprints.",
    overlayStyle: "ndwi",
  },
  {
    step: "03",
    title: "Terrarium D8 Catchment & Slope",
    tag: "MODELLED_ESTIMATE",
    summary:
      "DEM flow-accumulation models delineate upslope feeder catchments while community flags identify blocked inflow channels.",
    overlayStyle: "catchment",
  },
  {
    step: "04",
    title: "Composite Score & Cost per m³",
    tag: "MODELLED_ESTIMATE",
    summary:
      "Transparent 0–100 priority index compares recharge potential against CPWD/MGNREGS desiltation estimates to guide public budgets.",
    overlayStyle: "score",
  },
] as const;

export function HeritageAndCrisisChapters({
  overview,
  maduraiItems,
}: {
  overview: OverviewSummarySubset | null;
  maduraiItems: HomepageWaterBodyItem[];
}) {
  const [activeLayerIdx, setActiveLayerIdx] = useState(0);
  const orbitalWipeRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  const { scrollYProgress: wipeScroll } = useScroll({
    target: orbitalWipeRef,
    offset: ["start 85%", "center 40%"],
  });
  const clipInsetRight = useTransform(wipeScroll, [0, 1], ["78%", "0%"]);
  const wipeClipPath = useTransform(clipInsetRight, (r) => `inset(0 ${r} 0 0)`);

  const latestObs = overview?.latestObservations?.[0] ?? null;
  const topRec = overview?.topRecommendation ?? null;
  const currentState = ANALYSIS_STATES[activeLayerIdx] ?? ANALYSIS_STATES[0];

  return (
    <>
      {/* CALM HERITAGE CHAPTER — INDIA'S WATER ARCHITECTURE */}
      <section
        id="heritage"
        aria-labelledby="heritage-heading"
        className="bg-[#F5F8F2] text-[#1E2F2A] py-16 sm:py-24 px-4 sm:px-6 lg:px-8 border-b border-[#B9D9CC]"
      >
        <div className="mx-auto max-w-[1280px] space-y-10">
          <Reveal>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#276B5B]">
                  Traditional Infrastructure · Typologies
                </span>
                <h2
                  id="heritage-heading"
                  className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04] text-[#1E2F2A]"
                >
                  Centuries of hydraulic wisdom across India&apos;s climates.
                </h2>
              </div>
              <p className="text-sm sm:text-base text-[#465850] max-w-md leading-relaxed">
                Before modern pipelines, villages and cities captured erratic monsoon rain using
                climate-adapted stone wells, temple tanks, and interconnected earthen cascades.
              </p>
            </div>
          </Reveal>

          {/* Staggered Responsive Editorial Gallery */}
          <div
            role="region"
            aria-label="India's traditional water heritage gallery"
            tabIndex={0}
            className="flex lg:grid lg:grid-cols-5 gap-5 overflow-x-auto lg:overflow-visible snap-x snap-mandatory scrollbar-none pb-2"
          >
            {HERITAGE_PLATES.map((plate, index) => (
              <motion.article
                key={plate.code}
                initial={reduced ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{
                  duration: 0.55,
                  delay: reduced ? 0 : index * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="group snap-center shrink-0 w-[82vw] sm:w-[320px] lg:w-auto rounded-panel bg-[#FFFFFF] border border-[#B9D9CC] overflow-hidden shadow-[0_10px_28px_rgba(30,47,42,0.06)] flex flex-col justify-between transition-all duration-300 hover:-translate-y-1.5 hover:border-[#398B78] hover:shadow-[0_18px_38px_rgba(30,47,42,0.1)]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#344B45]">
                  <Image
                    src={plate.image}
                    alt={`${plate.title} traditional water structure in ${plate.region}`}
                    fill
                    sizes="(max-width: 640px) 82vw, (max-width: 1024px) 320px, 240px"
                    quality={80}
                    className={`${
                      plate.aspect === "portrait"
                        ? "object-cover object-top"
                        : "object-cover object-center"
                    } transition-transform duration-700 ease-out group-hover:scale-105`}
                  />
                  <span className="absolute top-3 left-3 rounded-full bg-[#1E2F2A]/88 border border-[#B9D9CC]/40 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-[#E9B94D]">
                    {plate.code}
                  </span>
                </div>
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#1E2F2A]">
                      {plate.title}
                    </h3>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#276B5B] mt-0.5">
                      {plate.region}
                    </p>
                    <p className="text-xs sm:text-sm text-[#465850] leading-relaxed mt-2">
                      {plate.role}
                    </p>
                  </div>
                  <p className="font-mono text-[10px] text-[#465850] pt-2.5 border-t border-[#DCEBDD]">
                    Photo: {plate.attribution}
                  </p>
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* SIGNATURE INTERACTIVE CHAPTER — BEFORE / AFTER SLIDER */}
      <section
        id="before-after"
        aria-labelledby="before-after-heading"
        className="bg-[#344B45] text-[#F5F8F2] py-16 sm:py-24 px-4 sm:px-6 lg:px-8"
      >
        <div className="mx-auto max-w-[1280px] space-y-10">
          <Reveal>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
              <div className="lg:col-span-7 space-y-3">
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E9B94D]">
                  Interactive Visual Comparison · Field Degradation vs Storage
                </span>
                <h2
                  id="before-after-heading"
                  className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04] text-[#F5F8F2]"
                >
                  Sedimentation and broken feeders quietly erase storage capacity.
                </h2>
              </div>
              <p className="lg:col-span-5 text-sm sm:text-base text-[#DCEBDD] leading-relaxed">
                Unchecked siltation seals aquifer percolation pores while encroachment severs the
                supply channels linking Tamil Nadu&apos;s kanmais. Drag or key through the slider
                to contrast both states.
              </p>
            </div>
          </Reveal>

          <BeforeAfterSlider
            beforeSrc="/media/madurai-lake-aerial.jpg"
            afterSrc="/media/madurai-degraded-eri.jpg"
            beforeAlt="Grass and scrub covering a dry silted tank bed at Thandalai Lake, Tamil Nadu"
            afterAlt="Stored monsoon water inside granite stone revetments at Vandiyur Teppakulam, Madurai"
            beforeLabel="BEFORE · Silted Dry Bed"
            afterLabel="AFTER · Active Basin Reference"
            caption="ILLUSTRATIVE VISUAL COMPARISON: Genuine Tamil Nadu site photographs comparing a dry vegetation-covered lakebed (Thandalai Lake) with retained water inside granite steps (Vandiyur Teppakulam, Madurai). Does not claim verified before/after restoration of a single basin."
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
            {[
              {
                title: "01 · Clay Siltation",
                text: "Eroded topsoil settles across tank beds, reducing live monsoon volume and sealing natural vertical recharge layers.",
              },
              {
                title: "02 · Blocked Supply Channels",
                text: "Urban construction across feeder kalvais isolates downstream kanmais even during above-average rainfall years.",
              },
              {
                title: "03 · Missing Baseline Evidence",
                text: "Without dated satellite and ground records before desilting starts, outcomes remain impossible to audit later.",
              },
            ].map((card, i) => (
              <Reveal key={card.title} delayMs={i * 90}>
                <div className="h-full rounded-card bg-[#1E2F2A]/75 border border-[#B9D9CC]/25 p-5 space-y-1.5 hover:border-[#E9B94D]/45 transition-colors">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#E9B94D]">
                    {card.title}
                  </p>
                  <p className="text-sm text-[#E6F0E6] leading-relaxed">{card.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* DENSE WORKED CASE STUDY — ONE TANK, ONE JOURNEY */}
      <WorkedExampleSection items={maduraiItems} />

      {/* DENSE SATELLITE INTELLIGENCE CHAPTER (GROUND-TO-ORBITAL WIPE + LAYER STACK) */}
      <section
        id="intelligence"
        aria-labelledby="intelligence-heading"
        className="bg-[#EDF4EC] text-[#1E2F2A] py-16 sm:py-24 px-4 sm:px-6 lg:px-8 border-b border-[#B9D9CC]"
      >
        <div className="mx-auto max-w-[1280px] space-y-12">
          <Reveal>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#276B5B]">
                  Remote Sensing &amp; Hydrological Stack
                </span>
                <h2
                  id="intelligence-heading"
                  className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04]"
                >
                  From ground masonry to orbital telemetry, layer by layer.
                </h2>
              </div>
              <p className="text-sm sm:text-base text-[#465850] max-w-md leading-relaxed">
                As you scroll, orbital Sentinel-2 L2A bands sweep across Madurai&apos;s tank
                polygons; switch layers below to inspect how water masks and D8 catchments drive
                restoration priority.
              </p>
            </div>
          </Reveal>

          {/* Scroll-Linked Ground -> Orbital Wipe Strip */}
          <div
            ref={orbitalWipeRef}
            className="relative w-full aspect-[16/9] max-h-[420px] rounded-panel overflow-hidden border border-[#B9D9CC] shadow-[0_18px_46px_rgba(30,47,42,0.1)] bg-[#1E2F2A]"
          >
            <Image
              src="/media/madurai-teppakulam.jpg"
              alt="Ground masonry tank view of Madurai Vandiyur Teppakulam"
              fill
              sizes="(max-width: 1280px) 100vw, 1280px"
              quality={80}
              className="object-cover"
            />
            <motion.div
              style={reduced ? undefined : { clipPath: wipeClipPath }}
              className="absolute inset-0 overflow-hidden will-change-[clip-path]"
            >
              <Image
                src="/media/madurai-satellite-esri.jpg"
                alt="Orbital view of Madurai Vaigai river basin and Vandiyur Kanmai"
                fill
                sizes="(max-width: 1280px) 100vw, 1280px"
                quality={82}
                className="object-cover"
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 1600 1000"
                className="absolute inset-0 w-full h-full pointer-events-none"
                preserveAspectRatio="xMidYMid slice"
              >
                <motion.path
                  pathLength={1}
                  strokeDasharray="1"
                  initial={reduced ? false : { strokeDashoffset: 1, opacity: 0.35 }}
                  whileInView={{ strokeDashoffset: 0, opacity: 1 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
                  d="M1160 278 L1382 268 L1395 438 L1215 470 L1146 392 Z M1102 686 L1150 686 L1150 730 L1102 730 Z M665 205 L712 222 L704 345 L678 332 Z"
                  fill="rgba(57, 139, 120, 0.28)"
                  stroke="#E9B94D"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
              </svg>
              <div
                aria-hidden="true"
                className="animate-sentinel-sweep pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-transparent via-[#5EEAD4]/25 to-transparent border-b border-[#E9B94D]/45"
              />
            </motion.div>

            <span className="pointer-events-none absolute bottom-3 left-3 sm:bottom-4 sm:left-4 z-10 rounded-full bg-[#1E2F2A]/90 border border-[#B9D9CC]/40 px-3.5 py-1.5 font-mono text-[10px] sm:text-[11px] text-[#DCEBDD]">
              Ground Tank Context -&gt; Sentinel-2 &amp; Esri Orbital Footprint Sweep
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3" role="tablist" aria-label="Analytical pipeline layers">
              {ANALYSIS_STATES.map((item, idx) => {
                const active = idx === activeLayerIdx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveLayerIdx(idx)}
                    className={`w-full text-left rounded-card p-5 border transition-all duration-200 ${
                      active
                        ? "bg-[#FFFFFF] border-[#398B78] shadow-[0_12px_28px_rgba(30,47,42,0.08)] -translate-y-0.5"
                        : "bg-[#F5F8F2] border-[#B9D9CC] hover:border-[#398B78]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#276B5B]">
                        Layer {item.step}
                      </span>
                      <span className="rounded-full bg-[#DCEBDD] px-2.5 py-0.5 font-mono text-[10px] text-[#294C40]">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#1E2F2A]">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#465850] leading-relaxed mt-1.5">
                      {item.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 rounded-panel bg-[#FFFFFF] border border-[#B9D9CC] p-4 sm:p-5 shadow-[0_16px_40px_rgba(30,47,42,0.08)] space-y-4">
              <div className="relative w-full aspect-[16/10] rounded-card overflow-hidden border border-[#B9D9CC] bg-[#1E2F2A]">
                <Image
                  src="/media/madurai-satellite-esri.jpg"
                  alt={`Madurai Vaigai basin ${currentState.title}`}
                  fill
                  sizes="(max-width: 1024px) 100vw, 720px"
                  quality={82}
                  className={`object-cover transition-all duration-500 ${
                    currentState.overlayStyle === "ndwi"
                      ? "contrast-125 saturate-50 brightness-90"
                      : currentState.overlayStyle === "catchment"
                        ? "saturate-75 contrast-110"
                        : ""
                  }`}
                />

                <AnimatePresence mode="wait">
                  {currentState.overlayStyle === "ndwi" ? (
                    <motion.svg
                      key="ndwi"
                      initial={reduced ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.35 }}
                      aria-hidden="true"
                      viewBox="0 0 1600 1000"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      preserveAspectRatio="xMidYMid slice"
                    >
                      <motion.path
                        pathLength={1}
                        strokeDasharray="1"
                        initial={reduced ? false : { strokeDashoffset: 1 }}
                        animate={{ strokeDashoffset: 0 }}
                        transition={{ duration: 0.9, ease: "easeOut" }}
                        d="M1160 278 L1382 268 L1395 438 L1215 470 L1146 392 Z M1102 686 L1150 686 L1150 730 L1102 730 Z M665 205 L712 222 L704 345 L678 332 Z"
                        fill="rgba(57, 139, 120, 0.58)"
                        stroke="#E9B94D"
                        strokeWidth="3.5"
                      />
                    </motion.svg>
                  ) : currentState.overlayStyle === "catchment" ? (
                    <motion.svg
                      key="catchment"
                      initial={reduced ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.35 }}
                      aria-hidden="true"
                      viewBox="0 0 1600 1000"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      preserveAspectRatio="xMidYMid slice"
                    >
                      <ellipse
                        cx="1270"
                        cy="370"
                        rx="260"
                        ry="190"
                        fill="rgba(233, 185, 77, 0.14)"
                        stroke="#E9B94D"
                        strokeWidth="3"
                        strokeDasharray="10 8"
                        className="animate-hydro-flow"
                      />
                      <path
                        d="M960 210 C1050 280, 1110 315, 1165 340 M1030 560 C1105 510, 1150 470, 1200 445"
                        fill="none"
                        stroke="#DCEBDD"
                        strokeWidth="4"
                        strokeDasharray="12 6"
                        className="animate-hydro-flow"
                      />
                    </motion.svg>
                  ) : currentState.overlayStyle === "score" && topRec ? (
                    <motion.div
                      key="score"
                      initial={reduced ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.3 }}
                      className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 rounded-card bg-[#FFFFFF]/96 border border-[#B9D9CC] p-4 shadow-xl flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#276B5B]">
                          Top Scored Site · {topRec.districtName}, {topRec.state}
                        </p>
                        <p className="font-serif text-lg font-semibold text-[#1E2F2A] truncate">
                          {topRec.name}
                        </p>
                        <p className="font-mono text-[11px] text-[#465850]">
                          {topRec.lat.toFixed(4)}°N, {topRec.lng.toFixed(4)}°E
                        </p>
                      </div>
                      <div className="flex items-center gap-4 font-mono tabular-metrics">
                        <div>
                          <p className="text-[10px] uppercase text-[#465850]">Score</p>
                          <p className="text-base sm:text-lg font-bold text-[#294C40]">
                            {topRec.compositeScore.toFixed(1)}/100
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-[#465850]">Cost Yield</p>
                          <p className="text-base sm:text-lg font-bold text-[#276B5B]">
                            ₹{Math.round(topRec.costPerM3Inr)}/m³
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-[#465850]">Est. Budget</p>
                          <p className="text-sm font-semibold text-[#1E2F2A]">
                            {formatCompactInr(topRec.costInr)}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>

                <div
                  aria-hidden="true"
                  className="animate-sentinel-sweep pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-transparent via-[#5EEAD4]/20 to-transparent border-b border-[#E9B94D]/40"
                />

                {latestObs ? (
                  <span className="absolute top-3 left-3 rounded-full bg-[#1E2F2A]/88 border border-[#B9D9CC]/35 px-3 py-1 font-mono text-[10px] text-[#DCEBDD] tabular-metrics">
                    <Satellite className="w-3 h-3 inline mr-1.5 text-[#E9B94D]" aria-hidden="true" />
                    {latestObs.sceneId.slice(0, 18)} ·{" "}
                    {new Date(latestObs.acquiredAt).toISOString().slice(0, 10)} · Cloud{" "}
                    {latestObs.cloudCoverPct.toFixed(1)}%
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#465850]">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-[#276B5B]" aria-hidden="true" />
                  View: <strong className="text-[#1E2F2A]">{currentState.title}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#276B5B]" aria-hidden="true" />
                  Provenance: {currentState.tag}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#276B5B]" aria-hidden="true" />
                  Madurai · {formatNumber(maduraiItems.length)} indexed nearby
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
