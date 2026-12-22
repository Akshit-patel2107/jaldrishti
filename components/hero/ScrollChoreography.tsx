"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, ShieldCheck, Sliders } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BeforeAfterSlider } from "@/components/data/BeforeAfterSlider";
import { GlassCard } from "@/components/glass/GlassCard";
import type { TopRecommendationData } from "@/components/hero/HeroRecommendationCard";
import type { OverviewAggregates } from "@/components/hero/SplitWaterHero";
import { formatCompactInr, formatNumber } from "@/lib/utils";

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

export function ScrollChoreography({
  aggregates,
  topRec,
  certificates,
}: {
  aggregates: OverviewAggregates | null;
  topRec: TopRecommendationData | null;
  certificates: Array<{ certificateNo: string; sha256: string; waterBodyName: string }>;
}) {
  const reducedMotion = useReducedMotion();

  // Scene 2: Pinned Aquifer & Stepwell Descent
  const descentRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: descentProgress } = useScroll({
    target: descentRef,
    offset: ["start start", "end end"],
  });
  const surfaceOpacity = useTransform(descentProgress, [0, 0.45], [0.85, 0.12]);
  const stepwellScale = useTransform(descentProgress, [0, 1], [1.02, 1.14]);
  const particleY = useTransform(descentProgress, [0, 1], [0, 260]);

  // Scene 3: Satellite Flyover & Spectral Sweep
  const flyoverRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: flyoverProgress } = useScroll({
    target: flyoverRef,
    offset: ["start start", "end end"],
  });
  const satScale = useTransform(flyoverProgress, [0, 1], [1.0, 1.2]);
  const sweepX = useTransform(flyoverProgress, [0, 1], ["-25%", "115%"]);

  // Scene 5: Live Assumption Sliders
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

  return (
    <div className="space-y-0">
      {/* SCENE 2: Pinned Aquifer & Stepwell Descent */}
      <section ref={descentRef} className="relative h-[165vh] border-t border-white/10">
        <div className="sticky top-0 h-dvh overflow-hidden flex items-center px-4 sm:px-6 lg:pl-24 lg:pr-10">
          {/* Layer 1: Sandstone Stepwell Photo */}
          <motion.div
            style={reducedMotion ? undefined : { scale: stepwellScale }}
            className="absolute inset-0 z-0"
          >
            <img
              src="/media/stepwell-baoli.jpg"
              alt="Chand Baori sandstone stepwell descending into groundwater"
              className="w-full h-full object-cover opacity-50"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(4,21,27,0.75) 0%, rgba(7,34,43,0.78) 60%, rgba(4,21,27,0.96) 100%)",
              }}
            />
          </motion.div>

          {/* Layer 2: Upper Monsoon Surface Transition */}
          <motion.div
            style={reducedMotion ? { opacity: 0.25 } : { opacity: surfaceOpacity }}
            className="absolute inset-0 z-0 pointer-events-none"
          >
            <img
              src="/media/hero-water-aerial.jpg"
              alt="Monsoon surface inflow"
              className="w-full h-full object-cover"
            />
          </motion.div>

          {/* Luminous Hydrological Flow Particles */}
          <motion.div
            aria-hidden="true"
            style={reducedMotion ? undefined : { y: particleY }}
            className="pointer-events-none absolute inset-x-0 top-20 z-10 flex justify-center gap-16 opacity-60"
          >
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="w-0.5 h-32 rounded-full bg-gradient-to-b from-cyanEnergy via-aqua to-rechargeLime blur-[0.5px]"
              />
            ))}
          </motion.div>

          <div className="relative z-20 mx-auto max-w-[1440px] w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-6 space-y-4">
              <span className="font-mono text-xs uppercase tracking-[0.22em] text-aqua">
                SCENE 02 // AQUIFER & STEPWELL DESCENT
              </span>
              <h2 className="font-display text-5xl sm:text-7xl uppercase leading-[0.88] text-inkLight">
                From Catchment Runoff To Deep Recharge
              </h2>
              <p className="text-sm sm:text-base text-inkMuted max-w-xl leading-relaxed">
                Every traditional baoli, kund, and tank links surface monsoon capture directly to
                unconfined aquifer strata. JALDRISHTI models SCS-CN daily runoff, HSG percolation,
                and siltation loss with zero guessed parameters.
              </p>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  k: "NASA POWER RAINFALL",
                  v: topRec ? `${formatNumber(aggregates?.totalRechargeM3Yr ?? 0)} m3/yr cohort` : "5-Yr Daily Series",
                  sub: "PRECTOTCORR daily aggregation",
                },
                {
                  k: "SOILGRIDS & HSG",
                  v: topRec ? `${topRec.districtName}, ${topRec.state}` : "USDA Texture → HSG A–D",
                  sub: "0–5cm percolation factor",
                },
                {
                  k: "AWS TERRARIUM D8",
                  v: topRec?.elevationM ? `${topRec.elevationM.toFixed(1)} m ASL` : "3x3 Horn Slope + D8",
                  sub: "Upstream catchment delineation",
                },
                {
                  k: "UNIT RECHARGE COST",
                  v: topRec ? `₹${topRec.costPerM3Inr.toFixed(1)} / m3` : "CPWD / MGNREGA SOR",
                  sub: "Itemized capital efficiency",
                },
              ].map((card) => (
                <GlassCard key={card.k} variant="dark" className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-aqua">
                    {card.k}
                  </p>
                  <p className="font-display text-3xl text-inkLight mt-1 truncate">{card.v}</p>
                  <p className="font-mono text-[11px] text-inkMuted mt-1 truncate">{card.sub}</p>
                </GlassCard>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SCENE 3: Satellite Geospatial Flyover & Sentinel Spectral Sweep */}
      <section ref={flyoverRef} className="relative h-[145vh] border-t border-white/10">
        <div className="sticky top-0 h-dvh overflow-hidden flex items-center px-4 sm:px-6 lg:pl-24 lg:pr-10">
          <motion.div
            style={reducedMotion ? undefined : { scale: satScale }}
            className="absolute inset-0 z-0"
          >
            <img
              src="/media/satellite-terrain.jpg"
              alt="Satellite watershed flyover terrain"
              className="w-full h-full object-cover opacity-45"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(135deg, rgba(4,21,27,0.86) 0%, rgba(11,50,64,0.58) 55%, rgba(4,21,27,0.92) 100%)",
              }}
            />
          </motion.div>

          {/* Animated Sentinel-2 Spectral Scan Beam */}
          <motion.div
            aria-hidden="true"
            style={reducedMotion ? undefined : { left: sweepX }}
            className="pointer-events-none absolute inset-y-0 w-36 z-10 bg-gradient-to-r from-transparent via-cyanEnergy/25 to-transparent border-x border-aqua/35"
          />

          <div className="relative z-20 mx-auto max-w-[1440px] w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-4">
              <span className="font-mono text-xs uppercase tracking-[0.22em] text-rechargeLime">
                SCENE 03 // SENTINEL-2 L2A SPECTRAL SWEEP
              </span>
              <h2 className="font-display text-5xl sm:text-7xl uppercase leading-[0.88]">
                Lost Water Bodies & NDWI Change Detection
              </h2>
              <p className="text-sm sm:text-base text-inkMuted max-w-xl leading-relaxed">
                Cross-referencing 38-year JRC Global Surface Water occurrence against recent
                Copernicus Sentinel-2 L2A Cloud-Optimized GeoTIFF windows exposes vanished tanks,
                encroached feeder channels, and post-monsoon surface spread recovery.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/lost"
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-rechargeLime text-darkText font-semibold text-xs uppercase px-6"
                >
                  Open Lost Water Finder <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/cascade"
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-full border border-white/25 bg-abyss/70 px-6 text-xs font-mono uppercase text-inkLight hover:border-cyanEnergy"
                >
                  Explore Tank Cascades
                </Link>
              </div>
            </div>

            <GlassCard variant="dark" className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="text-aqua">SPECTRAL BAND PIPELINE</span>
                <span className="text-rechargeLime">10m / 20m COG</span>
              </div>
              <div className="space-y-2.5 font-mono text-xs">
                {[
                  { label: "NDWI = (B03 - B08) / (B03 + B08)", pct: 86, color: "bg-cyanEnergy" },
                  { label: "MNDWI = (B03 - B11) / (B03 + B11)", pct: 92, color: "bg-aqua" },
                  { label: "NDVI = (B08 - B04) / (B08 + B04)", pct: 74, color: "bg-rechargeLime" },
                ].map((b) => (
                  <div key={b.label} className="space-y-1">
                    <span className="text-[11px] text-inkLight block truncate">{b.label}</span>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className={`h-full rounded-full ${b.color}`} style={{ width: `${b.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        </div>
      </section>

      {/* SCENE 4: Before / After Restoration Scrubber */}
      <section className="py-20 px-4 sm:px-6 lg:pl-24 lg:pr-10 border-t border-white/10">
        <div className="mx-auto max-w-[1440px] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
                SCENE 04 // RESTORATION OUTCOME
              </span>
              <h2 className="font-display text-4xl sm:text-6xl uppercase leading-none mt-1">
                Silted Bed vs Restored Storage
              </h2>
            </div>
            <Link
              href="/detection"
              className="font-mono text-xs text-rechargeLime hover:underline shrink-0"
            >
              Start District Ingestion →
            </Link>
          </div>
          <BeforeAfterSlider />
        </div>
      </section>

      {/* SCENE 5: Live Assumption Sliders + MRV Proof Ticker */}
      <section className="py-20 px-4 sm:px-6 lg:pl-24 lg:pr-10 border-t border-white/10">
        <div className="mx-auto max-w-[1440px] grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <GlassCard variant="dark" className="lg:col-span-7 space-y-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-rechargeLime" />
                <h2 className="text-xl font-semibold">Live Hydrological Assumption Sliders</h2>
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

          <GlassCard variant="dark" className="lg:col-span-5 flex flex-col justify-between space-y-4 min-w-0">
            <div className="space-y-3">
              <div className="flex items-center gap-2 font-mono text-xs text-aqua">
                <ShieldCheck className="w-4 h-4 text-rechargeLime" />
                <span>VERIFIED MRV LEDGER</span>
              </div>
              <h2 className="text-xl font-semibold">Cryptographic MRV & Transparency Portal</h2>
              {certificates.length > 0 ? (
                <div className="space-y-2 font-mono text-xs">
                  {certificates.map((c) => (
                    <Link
                      key={c.sha256}
                      href={`/verify/${c.sha256}`}
                      className="block rounded-control bg-abyss/70 border border-white/10 p-2.5 hover:border-cyanEnergy"
                    >
                      <span className="text-rechargeLime font-semibold block">{c.certificateNo}</span>
                      <span className="text-inkMuted truncate block">{c.waterBodyName}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-inkMuted leading-relaxed">
                  Every Sentinel-2 before/after MRV run issues a canonical SHA-256 certificate PDF
                  verifiable publicly without login.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link
                href="/complaints"
                className="min-h-[40px] inline-flex items-center justify-center rounded-control border border-white/15 font-mono text-xs hover:border-cyanEnergy"
              >
                Complaints Loop
              </Link>
              <Link
                href="/portal"
                className="min-h-[40px] inline-flex items-center justify-center rounded-control bg-rechargeLime text-darkText font-semibold text-xs"
              >
                Public Portal
              </Link>
            </div>
          </GlassCard>
        </div>
      </section>
    </div>
  );
}
