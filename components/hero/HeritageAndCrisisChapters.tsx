"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Eye, MapPin, Satellite, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BeforeAfterSlider } from "@/components/data/BeforeAfterSlider";
import { formatCompactInr, formatNumber } from "@/lib/utils";

gsap.registerPlugin(ScrollTrigger);

const HERITAGE_PLATES = [
  {
    code: "01 / VAV",
    title: "Rani ki Vav",
    region: "Patan, Gujarat · 11th Century",
    role: "Subterranean multi-storey stepwell built to tap alluvial aquifers through drought years.",
    image: "/media/rani-ki-vav.jpg",
    attribution: "Azaz.sayyad · Wikimedia Commons (CC BY-SA 3.0)",
  },
  {
    code: "02 / BAOLI",
    title: "Chand Baori",
    region: "Abhaneri, Rajasthan · 9th Century",
    role: "3,500 symmetric basalt steps moderating evaporation and capturing monsoon runoff.",
    image: "/media/stepwell-baoli.jpg",
    attribution: "Daniel Villafruela · Wikimedia Commons (CC BY-SA 3.0)",
  },
  {
    code: "03 / KUND",
    title: "Surya Kund",
    region: "Modhera, Gujarat · 1026 CE",
    role: "Stepped rectangular temple reservoir engineered for seasonal percolation and community bathing.",
    image: "/media/modhera-kund.jpg",
    attribution: "Bernard Gagnon · Wikimedia Commons (CC BY-SA 3.0)",
  },
  {
    code: "04 / ERI",
    title: "Vandiyur Mariamman Teppakulam",
    region: "Madurai, Tamil Nadu · Vaigai Basin",
    role: "Granite-lined cascade tank linked by ancient surplus channels from the Vaigai River.",
    image: "/media/madurai-degraded-eri.jpg",
    attribution: "Wikimedia Commons contributor (CC BY-SA 3.0)",
  },
  {
    code: "05 / JOHAD",
    title: "Gramin Johad Bund",
    region: "Semi-Arid Rajasthan",
    role: "Community earthen crescent embankment arresting flash runoff to recharge village dugwells.",
    image: "/media/johad-rajasthan.jpg",
    attribution: "LRBurdak · Wikimedia Commons (CC BY 2.5)",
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
      "10-meter multi-spectral bands (B03 Green, B04 Red, B08 NIR, B11 SWIR) ingested from Element84 Earth Search STAC without cloud interference.",
    overlayStyle: "none",
  },
  {
    step: "02",
    title: "MNDWI & NDWI Water-Spread Mask",
    tag: "OBSERVED_SATELLITE",
    summary:
      "Normalized Difference Water Index highlights true monsoon water persistence versus dry silted beds along verified OSM polygon boundaries.",
    overlayStyle: "ndwi",
  },
  {
    step: "03",
    title: "Catchment, Slope & Encroachment",
    tag: "MODELLED_ESTIMATE",
    summary:
      "AWS Terrarium DEM computes D8 upslope contributing area while SoilGrids HSG and citizen boundary flags expose feeder channel blockages.",
    overlayStyle: "catchment",
  },
  {
    step: "04",
    title: "Composite Score & Cost per m3",
    tag: "MODELLED_ESTIMATE",
    summary:
      "Transparent 0–100 score balances hydrological recharge yield, CPWD/MGNREGS restoration cost, community dependency, and encroachment urgency.",
    overlayStyle: "score",
  },
] as const;

export function HeritageAndCrisisChapters({
  overview,
}: {
  overview: OverviewSummarySubset | null;
}) {
  const heritageWrapperRef = useRef<HTMLDivElement | null>(null);
  const heritageTrackRef = useRef<HTMLDivElement | null>(null);
  const crisisRef = useRef<HTMLElement | null>(null);
  const satelliteSectionRef = useRef<HTMLElement | null>(null);
  const wipeLayerRef = useRef<HTMLDivElement | null>(null);
  const boundarySvgRef = useRef<SVGPathElement | null>(null);

  const [scrubSliderPos, setScrubSliderPos] = useState(52);
  const [activeLayerIdx, setActiveLayerIdx] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const mm = gsap.matchMedia();

    // Desktop Horizontal Pinned Gallery (Scene 02)
    mm.add("(min-width: 1024px)", () => {
      const wrap = heritageWrapperRef.current;
      const track = heritageTrackRef.current;
      if (!wrap || !track) return;

      const getScrollDist = () => Math.max(0, track.scrollWidth - wrap.clientWidth);
      gsap.to(track, {
        x: () => -getScrollDist(),
        ease: "none",
        scrollTrigger: {
          trigger: wrap,
          pin: true,
          scrub: 0.75,
          end: () => `+=${Math.max(1200, getScrollDist() * 1.15)}`,
          invalidateOnRefresh: true,
        },
      });
    });

    // Crisis Before/After Scroll Scrub (Scene 03)
    const crisis = crisisRef.current;
    const crisisCtx = gsap.context(() => {
      if (crisis) {
        ScrollTrigger.create({
          trigger: crisis,
          start: "top 65%",
          end: "bottom 35%",
          scrub: true,
          onUpdate: (self) => {
            setScrubSliderPos(18 + self.progress * 66);
          },
        });
      }

      // Satellite clip-path wipe + polygon boundary draw (Scene 04)
      const satSec = satelliteSectionRef.current;
      const wipe = wipeLayerRef.current;
      const pathEl = boundarySvgRef.current;
      if (satSec && wipe) {
        gsap.fromTo(
          wipe,
          { clipPath: "inset(0 100% 0 0)" },
          {
            clipPath: "inset(0 0% 0 0)",
            ease: "none",
            scrollTrigger: {
              trigger: satSec,
              start: "top 60%",
              end: "center 35%",
              scrub: 0.6,
            },
          }
        );
      }
      if (satSec && pathEl) {
        const len = pathEl.getTotalLength();
        gsap.set(pathEl, { strokeDasharray: len, strokeDashoffset: len });
        gsap.to(pathEl, {
          strokeDashoffset: 0,
          duration: 1.5,
          ease: "power2.out",
          scrollTrigger: {
            trigger: satSec,
            start: "top 40%",
          },
        });
      }
    });

    return () => {
      mm.revert();
      crisisCtx.revert();
    };
  }, []);

  const latestObs = overview?.latestObservations?.[0] ?? null;
  const topRec = overview?.topRecommendation ?? null;
  const currentState = ANALYSIS_STATES[activeLayerIdx] ?? ANALYSIS_STATES[0];

  return (
    <>
      {/* SCENE 02 — INDIA'S WATER HERITAGE */}
      <section
        id="heritage"
        ref={heritageWrapperRef}
        className="relative bg-[#F5F8F2] text-[#1E2F2A] py-20 lg:py-24 overflow-hidden border-b border-[#B9D9CC]"
      >
        <div className="mx-auto max-w-[1360px] px-4 sm:px-8 mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#398B78]">
              Scene 02 · India&apos;s Water Heritage
            </span>
            <h2 className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04] text-[#1E2F2A]">
              Centuries of wisdom. A heritage worth protecting.
            </h2>
          </div>
          <p className="text-sm sm:text-base text-[#52645C] max-w-md leading-relaxed">
            Across semi-arid western sands and Tamil Nadu&apos;s gentle river plains, communities
            engineered stepwells, kunds, eris, and johads to harvest brief monsoons for agriculture,
            drinking security, and year-round aquifer recharge.
          </p>
        </div>

        {/* Desktop horizontal scrubbed track / Mobile snap-scroll cards */}
        <div
          ref={heritageTrackRef}
          tabIndex={0}
          role="region"
          aria-label="India's Water Heritage gallery"
          className="flex gap-6 px-4 sm:px-8 lg:w-max overflow-x-auto lg:overflow-visible snap-x snap-mandatory lg:snap-none scrollbar-none pb-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#398B78]"
        >
          {HERITAGE_PLATES.map((plate) => (
            <article
              key={plate.code}
              className="snap-center shrink-0 w-[85vw] sm:w-[420px] lg:w-[480px] rounded-panel bg-[#FFFFFF] border border-[#B9D9CC] overflow-hidden shadow-[0_14px_38px_rgba(30,47,42,0.07)] flex flex-col justify-between"
            >
              <div className="relative h-72 sm:h-80 overflow-hidden bg-[#344B45]">
                <img
                  src={plate.image}
                  alt={`${plate.title} in ${plate.region}`}
                  className="w-full h-full object-cover transition-transform duration-700 hover:scale-105"
                  loading="lazy"
                />
                <span className="absolute top-4 left-4 rounded-full bg-[#1E2F2A]/85 backdrop-blur-sm border border-[#B9D9CC]/40 px-3.5 py-1 font-mono text-[11px] uppercase tracking-widest text-[#E9B94D]">
                  {plate.code}
                </span>
              </div>
              <div className="p-6 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-serif text-2xl font-semibold text-[#1E2F2A]">
                    {plate.title}
                  </h3>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#398B78] mt-0.5">
                    {plate.region}
                  </p>
                  <p className="text-sm text-[#52645C] leading-relaxed mt-3">{plate.role}</p>
                </div>
                <p className="font-mono text-[10px] text-[#52645C]/80 pt-3 border-t border-[#DCEBDD]">
                  Photo: {plate.attribution}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* SCENE 03 — THE DISAPPEARING WATER HERITAGE */}
      <section
        id="mission"
        ref={crisisRef}
        className="relative bg-[#344B45] text-[#F5F8F2] py-20 sm:py-28 px-4 sm:px-8"
      >
        <div className="mx-auto max-w-[1280px] space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7 space-y-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#E9B94D]">
                Scene 03 · Disappearing Lifelines
              </span>
              <h2 className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.03] text-[#F5F8F2]">
                But many of these lifelines are disappearing.
              </h2>
            </div>
            <div className="lg:col-span-5 text-sm sm:text-base text-[#DCEBDD] leading-relaxed">
              Sedimentation, blocked feeder inlets, solid-waste dumping, and urban encroachment turn
              living percolation tanks into dry depressions. Without systematic mapping, structures
              vanish from revenue records before restoration begins.
            </div>
          </div>

          <BeforeAfterSlider
            beforeSrc="/media/madurai-lake-aerial.jpg"
            afterSrc="/media/madurai-degraded-eri.jpg"
            beforeLabel="Dry Vegetated Tank Bed (Thandalai Lake, TN)"
            afterLabel="Retained Storage (Vandiyur Teppakulam, Madurai)"
            externalPosition={scrubSliderPos}
            caption="OBSERVATION NOTE: Real Tamil Nadu site photographs comparing a silted grassy lakebed against retained monsoon tank storage — shown cleanly side-by-side without fabricated AI restoration imagery."
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-card bg-[#1E2F2A]/55 border border-[#B9D9CC]/25 p-5 space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#E9B94D]">
                Siltation &amp; Bed Rise
              </p>
              <p className="text-sm text-[#DCEBDD] leading-relaxed">
                Unchecked sheet erosion deposits clay silt across tank beds, sealing natural
                vertical recharge pores into underlying aquifers.
              </p>
            </div>
            <div className="rounded-card bg-[#1E2F2A]/55 border border-[#B9D9CC]/25 p-5 space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#E9B94D]">
                Severed Feeder Channels
              </p>
              <p className="text-sm text-[#DCEBDD] leading-relaxed">
                Encroachment on upstream supply kalvais isolates downstream kanmais during peak
                northeast monsoon storms in Madurai.
              </p>
            </div>
            <div className="rounded-card bg-[#1E2F2A]/55 border border-[#B9D9CC]/25 p-5 space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#E9B94D]">
                Unverified Outcomes
              </p>
              <p className="text-sm text-[#DCEBDD] leading-relaxed">
                Conventional desilting lacks before/after satellite proof. JALDRISHTI anchors every
                claim to immutable STAC scene hashes.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SCENE 04 — SEE WHAT SATELLITES SEE */}
      <section
        id="intelligence"
        ref={satelliteSectionRef}
        className="relative bg-[#F5F8F2] text-[#1E2F2A] py-20 sm:py-28 px-4 sm:px-8 border-b border-[#B9D9CC]"
      >
        <div className="mx-auto max-w-[1280px] space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7 space-y-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#398B78]">
                Scene 04 · Aerial to Orbital Intelligence
              </span>
              <h2 className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.03] text-[#1E2F2A]">
                From the sky, we see what the ground cannot.
              </h2>
            </div>
            <p className="lg:col-span-5 text-sm sm:text-base text-[#52645C] leading-relaxed">
              Multi-spectral Sentinel-2 L2A scenes and 30-year JRC Global Surface Water histories
              reveal shrinking surface spread and severed cascade links across the entire Madurai
              basin in a single pass.
            </p>
          </div>

          <div className="relative w-full aspect-[16/9] max-h-[540px] rounded-panel overflow-hidden border border-[#B9D9CC] shadow-[0_22px_54px_rgba(30,47,42,0.12)] bg-[#1E2F2A]">
            {/* Ground Perspective Base */}
            <img
              src="/media/madurai-teppakulam.jpg"
              alt="Ground view of Madurai Vandiyur Teppakulam tank masonry"
              className="absolute inset-0 w-full h-full object-cover"
              loading="lazy"
            />

            {/* Orbital Satellite Wipe Layer */}
            <div ref={wipeLayerRef} className="absolute inset-0 overflow-hidden">
              <img
                src="/media/madurai-satellite-esri.jpg"
                alt="Orbital satellite view over Madurai Vaigai River and Vandiyur Kanmai"
                className="w-full h-full object-cover"
                loading="lazy"
              />
              {/* Real tank polygon trace over Vandiyur & Teppakulam */}
              <svg
                aria-hidden="true"
                viewBox="0 0 1600 1000"
                className="absolute inset-0 w-full h-full pointer-events-none"
                preserveAspectRatio="xMidYMid slice"
              >
                <path
                  ref={boundarySvgRef}
                  d="M1160 278 L1382 268 L1395 438 L1215 470 L1146 392 Z M1102 686 L1150 686 L1150 730 L1102 730 Z M665 205 L712 222 L704 345 L678 332 Z"
                  fill="rgba(57, 139, 120, 0.24)"
                  stroke="#E9B94D"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* Real Satellite Metadata Tag */}
            <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#1E2F2A]/88 backdrop-blur-md border border-[#B9D9CC]/40 px-4 py-2 font-mono text-[11px] text-[#DCEBDD]">
                <Satellite className="w-3.5 h-3.5 text-[#E9B94D]" aria-hidden="true" />
                <span>OBSERVED_SATELLITE · Madurai Basin (9.89–9.96°N, 78.08–78.17°E)</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#1E2F2A]/88 backdrop-blur-md border border-[#B9D9CC]/40 px-4 py-2 font-mono text-[11px] text-[#DCEBDD] tabular-metrics">
                {latestObs ? (
                  <span>
                    {latestObs.sceneId.slice(0, 22)} ·{" "}
                    {new Date(latestObs.acquiredAt).toISOString().slice(0, 10)} · Cloud{" "}
                    {latestObs.cloudCoverPct.toFixed(1)}%
                  </span>
                ) : (
                  <span>Sentinel-2 L2A STAC + Esri Maxar Reference</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SCENE 05 — INTELLIGENCE BEHIND RESTORATION */}
      <section className="bg-[#EDF4EC] text-[#1E2F2A] py-20 sm:py-24 px-4 sm:px-8 border-b border-[#B9D9CC]">
        <div className="mx-auto max-w-[1280px] space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#398B78]">
                Scene 05 · Analytical Pipeline Layers
              </span>
              <h2 className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04]">
                Layer by layer, telemetry becomes restoration priority.
              </h2>
            </div>
            <p className="text-sm text-[#52645C] max-w-md leading-relaxed">
              Inspect how raw orbital pixels combine with DEM catchments, soil hydrology, and cited
              unit rates to rank sites by groundwater yield per rupee—with zero fabricated accuracy
              claims.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Layer Switcher Cards */}
            <div className="lg:col-span-5 space-y-3">
              {ANALYSIS_STATES.map((item, idx) => {
                const active = idx === activeLayerIdx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setActiveLayerIdx(idx)}
                    className={`w-full text-left rounded-card p-5 border transition-all ${
                      active
                        ? "bg-[#FFFFFF] border-[#398B78] shadow-[0_12px_30px_rgba(30,47,42,0.08)]"
                        : "bg-[#F5F8F2] border-[#B9D9CC] hover:border-[#398B78]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#398B78]">
                        Layer {item.step}
                      </span>
                      <span className="rounded-full bg-[#DCEBDD] px-2.5 py-0.5 font-mono text-[10px] text-[#344B45]">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="font-serif text-xl font-semibold text-[#1E2F2A]">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#52645C] leading-relaxed mt-1.5">
                      {item.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Active Layer Visual Viewport */}
            <div className="lg:col-span-7 rounded-panel bg-[#FFFFFF] border border-[#B9D9CC] p-4 sm:p-5 shadow-[0_16px_42px_rgba(30,47,42,0.08)] space-y-4">
              <div className="relative w-full aspect-[16/10] rounded-card overflow-hidden border border-[#B9D9CC] bg-[#1E2F2A]">
                <img
                  src="/media/madurai-satellite-esri.jpg"
                  alt={`Madurai ${currentState.title}`}
                  className={`w-full h-full object-cover transition-all duration-500 ${
                    currentState.overlayStyle === "ndwi"
                      ? "contrast-125 saturate-50 brightness-90"
                      : currentState.overlayStyle === "catchment"
                        ? "saturate-75 contrast-110"
                        : ""
                  }`}
                />

                {currentState.overlayStyle === "ndwi" ? (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 1600 1000"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    preserveAspectRatio="xMidYMid slice"
                  >
                    <path
                      d="M1160 278 L1382 268 L1395 438 L1215 470 L1146 392 Z M1102 686 L1150 686 L1150 730 L1102 730 Z M665 205 L712 222 L704 345 L678 332 Z"
                      fill="rgba(57, 139, 120, 0.62)"
                      stroke="#DCEBDD"
                      strokeWidth="3"
                    />
                  </svg>
                ) : null}

                {currentState.overlayStyle === "catchment" ? (
                  <svg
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
                    />
                    <path
                      d="M960 210 C1050 280, 1110 315, 1165 340 M1030 560 C1105 510, 1150 470, 1200 445"
                      fill="none"
                      stroke="#DCEBDD"
                      strokeWidth="4"
                    />
                  </svg>
                ) : null}

                {currentState.overlayStyle === "score" && topRec ? (
                  <div className="absolute bottom-4 left-4 right-4 rounded-card bg-[#FFFFFF]/95 border border-[#B9D9CC] p-4 shadow-xl flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-[#398B78]">
                        Ranked Candidate · {topRec.districtName}, {topRec.state}
                      </p>
                      <p className="font-serif text-lg font-semibold text-[#1E2F2A]">
                        {topRec.name}
                      </p>
                      <p className="font-mono text-[11px] text-[#52645C]">
                        {topRec.lat.toFixed(4)}°N, {topRec.lng.toFixed(4)}°E · Area{" "}
                        {formatNumber(Math.round(topRec.areaM2))} m²
                      </p>
                    </div>
                    <div className="flex items-center gap-4 font-mono tabular-metrics">
                      <div>
                        <p className="text-[10px] uppercase text-[#52645C]">Score</p>
                        <p className="text-lg font-bold text-[#344B45]">
                          {topRec.compositeScore.toFixed(1)}/100
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-[#52645C]">Cost Yield</p>
                        <p className="text-lg font-bold text-[#398B78]">
                          ₹{Math.round(topRec.costPerM3Inr)}/m³
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-[#52645C]">Est. Budget</p>
                        <p className="text-sm font-semibold text-[#1E2F2A]">
                          {formatCompactInr(topRec.costInr)}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#52645C]">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-[#398B78]" aria-hidden="true" />
                  Active View: <strong className="text-[#1E2F2A]">{currentState.title}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#398B78]" aria-hidden="true" />
                  Provenance: {currentState.tag}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#398B78]" aria-hidden="true" />
                  Madurai Basin
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
