"use client";

import { ArrowRight, CheckCircle2, MapPin, ShieldCheck, Waves } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BeforeAfterSlider } from "@/components/data/BeforeAfterSlider";
import type { DistrictHotspot } from "@/components/data/IndiaHotspotMap";
import { KpiTile } from "@/components/data/KpiTile";
import { GlassCard } from "@/components/glass/GlassCard";
import { GlassNav } from "@/components/glass/GlassNav";
import { ProvenanceBadge } from "@/components/glass/ProvenanceBadge";
import { VerticalDock } from "@/components/glass/VerticalDock";
import {
  HeroRecommendationCard,
  type TopRecommendationData,
} from "@/components/hero/HeroRecommendationCard";
import { SplitWaterHero, type OverviewAggregates } from "@/components/hero/SplitWaterHero";
import { IndexChart, type ObservationPoint } from "@/components/monitor/IndexChart";
import { EmptyState } from "@/components/states/EmptyState";
import { Skeleton } from "@/components/states/Skeleton";
import { formatCompactInr, formatNumber } from "@/lib/utils";

const IndiaHotspotMap = dynamic(
  () => import("@/components/data/IndiaHotspotMap").then((m) => m.IndiaHotspotMap),
  { ssr: false, loading: () => <Skeleton className="h-[310px] w-full rounded-control" /> }
);

interface ValidationFeedItem {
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

interface OverviewPayload {
  meta?: { total: number; dbConnected: boolean; notice?: string };
  aggregates: OverviewAggregates;
  topRecommendation: TopRecommendationData | null;
  hotspots: DistrictHotspot[];
  latestObservations: ObservationPoint[];
  latestValidations: ValidationFeedItem[];
}

export default function HomePage() {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch("/api/overview", { signal, cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as OverviewPayload;
        setData(json);
      }
    } catch {
      // Keep UI clean; empty/unconfigured state displays actionable CTA
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void loadOverview(ac.signal);
    return () => ac.abort();
  }, [loadOverview]);

  const agg = data?.aggregates;
  const dbNotice = data?.meta && !data.meta.dbConnected ? data.meta.notice : null;

  return (
    <div className="min-h-dvh bg-abyss text-inkLight overflow-x-hidden">
      <GlassNav />
      <VerticalDock />

      <main>
        <SplitWaterHero aggregates={agg ?? null} />

        {/* Overlapping Wide Frosted-Glass Bento (SeaGuard Composition) */}
        <section className="relative -mt-16 pb-20 px-4 sm:px-6 lg:pl-24 lg:pr-10 z-20">
          <div className="mx-auto max-w-[1440px] space-y-6">
            {dbNotice ? (
              <div className="glass-dark rounded-card p-4 border border-cyanEnergy/35 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                <span className="text-aqua">{dbNotice}</span>
                <Link href="/detection" className="text-rechargeLime hover:underline">
                  Configure DB & Scan District →
                </Link>
              </div>
            ) : null}

            {/* Today's Hydrology Analytics KPI Row */}
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-[144px]" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <KpiTile
                  label="Structures Mapped"
                  value={agg ? formatNumber(agg.totalStructures) : "0"}
                  sublabel={
                    agg ? `${agg.enrichedCount} enriched via NASA/SoilGrids/DEM` : "Run district scan"
                  }
                  badge={
                    <ProvenanceBadge
                      source="OSM OVERPASS"
                      timestamp={agg?.lastExternalSyncAt}
                    />
                  }
                />
                <KpiTile
                  label="Est. Annual Recharge"
                  value={
                    agg && agg.scoredCount > 0
                      ? `${formatNumber(agg.totalRechargeM3Yr)} m3`
                      : "0 m3"
                  }
                  sublabel="SCS-CN + HSG infiltration model"
                />
                <KpiTile
                  label="Validated Cohorts"
                  value={agg ? formatNumber(agg.validatedCount) : "0"}
                  sublabel={
                    agg ? `${agg.scoredCount} ranked in district cohorts` : "Field validation queue"
                  }
                />
                <KpiTile
                  label="Restoration Capex"
                  value={
                    agg && agg.scoredCount > 0 ? formatCompactInr(agg.totalCostInr) : "₹0"
                  }
                  sublabel={
                    agg?.avgCostPerM3Inr !== null && agg?.avgCostPerM3Inr !== undefined
                      ? `Mean ₹${agg.avgCostPerM3Inr.toFixed(1)} per m3/yr`
                      : "Cited CPWD/MGNREGA unit rates"
                  }
                />
              </div>
            )}

            {/* Satellite Relief Hotspot Map + Sentinel-2 Spectral Telemetry */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <GlassCard
                variant="dark"
                className="lg:col-span-6 min-w-0 h-full"
                header={
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-semibold">Hotspot Relief Map</h2>
                    <Link
                      href="/map"
                      className="font-mono text-xs text-cyanEnergy hover:underline shrink-0"
                    >
                      View Full Map →
                    </Link>
                  </div>
                }
              >
                <IndiaHotspotMap hotspots={data?.hotspots ?? []} />
              </GlassCard>

              <GlassCard
                variant="dark"
                className="lg:col-span-6 min-w-0 h-full flex flex-col justify-between"
                header={
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-xl font-semibold">Sentinel-2 L2A Spectral Telemetry</h2>
                      <p className="text-xs text-inkMuted mt-0.5">
                        Real COG-window NDWI & NDVI observations across monitored water bodies
                      </p>
                    </div>
                    <ProvenanceBadge
                      source="EARTH SEARCH STAC"
                      timestamp={data?.latestObservations[0]?.acquiredAt ?? agg?.lastExternalSyncAt}
                    />
                  </div>
                }
              >
                <IndexChart data={data?.latestObservations ?? []} />
              </GlassCard>
            </div>

            {/* Primary Recommendation HUD + Optimizer Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 min-w-0">
                <HeroRecommendationCard
                  recommendation={data?.topRecommendation ?? null}
                  mode="PRIORITISE"
                />
              </div>

              <GlassCard
                variant="light"
                className="lg:col-span-5 min-w-0 flex flex-col justify-between"
                header={
                  <span className="font-mono text-xs uppercase tracking-widest text-teal">
                    0/1 Knapsack Budget Optimizer
                  </span>
                }
              >
                <div className="space-y-3">
                  <h2 className="font-display text-4xl sm:text-5xl leading-none uppercase text-darkText">
                    Maximise Recharge Per Rupee
                  </h2>
                  <p className="text-sm text-darkText/85 leading-relaxed">
                    Allocate ₹1 Lakh to ₹100 Cr district or CSR restoration budgets across ranked
                    baolis, tanks, and kunds using deterministic dynamic programming and cited CPWD
                    Schedule of Rates.
                  </p>
                </div>
                <div className="pt-6 flex flex-wrap gap-3">
                  <Link
                    href="/pipeline"
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-control bg-darkText text-inkLight text-xs font-semibold uppercase tracking-wider px-5 py-3 hover:bg-teal transition-colors"
                  >
                    <span>Launch Optimizer</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/settings"
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-control border border-darkText/25 text-darkText text-xs font-mono uppercase px-4 py-3 hover:bg-white/40 transition-colors"
                  >
                    Inspect Unit Rates
                  </Link>
                </div>
              </GlassCard>
            </div>

            {/* Community Ground-Truth Feed */}
            <GlassCard
              variant="dark"
              className="min-w-0"
              header={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-semibold">Community Ground-Truth Feed</h2>
                  <Link
                    href="/validate"
                    className="font-mono text-xs text-rechargeLime hover:underline"
                  >
                    Submit Field Validation →
                  </Link>
                </div>
              }
            >
              {data && data.latestValidations.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {data.latestValidations.map((v) => (
                    <Link
                      key={v.id}
                      href={`/waterbody/${v.waterBodyId}`}
                      className="flex gap-3 rounded-control bg-abyss/60 border border-white/10 p-3 hover:border-cyanEnergy transition-colors min-w-0"
                    >
                      <img
                        src={v.photoPath}
                        alt={`Field photo of ${v.waterBodyName}`}
                        className="w-16 h-16 rounded-control object-cover shrink-0 border border-white/15"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-inkLight truncate">
                          {v.waterBodyName}
                        </p>
                        <p className="font-mono text-[11px] text-aqua truncate">
                          {v.validatorName} ({v.role})
                        </p>
                        <p className="font-mono text-[10px] text-inkMuted tabular-metrics mt-0.5 truncate">
                          <MapPin className="w-3 h-3 inline mr-1" aria-hidden="true" />
                          {v.lat.toFixed(4)}, {v.lng.toFixed(4)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<CheckCircle2 className="w-5 h-5" />}
                  title="No community validations synced yet"
                  description="Field validators can capture GPS coordinates, site photos, and siltation/encroachment flags offline or online at /validate."
                  action={
                    <Link
                      href="/validate"
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs px-4 py-2"
                    >
                      Open Validation Queue
                    </Link>
                  }
                />
              )}
            </GlassCard>
          </div>
        </section>

        {/* 3-Stage Hydrological Loop over Real Satellite Terrain */}
        <section className="relative py-20 px-4 sm:px-6 lg:pl-24 lg:pr-10 overflow-hidden border-t border-white/10">
          <img
            src="/media/satellite-terrain.jpg"
            alt="Satellite view of watershed terrain"
            className="absolute inset-0 w-full h-full object-cover opacity-25"
            loading="lazy"
          />
          <div className="relative z-10 mx-auto max-w-[1440px] space-y-8">
            <div className="max-w-2xl">
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
                TRANSPARENT METHODOLOGY
              </span>
              <h2 className="font-display text-5xl sm:text-6xl uppercase leading-none mt-2">
                Three Deterministic Stages
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  step: "01",
                  title: "Detect & Enrich",
                  body: "Overpass discovers historical stepwells, tanks, kunds, eris, and ponds. NASA POWER, ISRIC SoilGrids, AWS Terrarium D8, and Sentinel-2 L2A enrich physical baselines.",
                  icon: Waves,
                },
                {
                  step: "02",
                  title: "Validate & Optimise",
                  body: "Field validators supply GPS-locked survey photos, siltation %, and encroachment flags. SCS-CN + HSG recharge and CPWD rates feed the exact 0/1 knapsack optimizer.",
                  icon: CheckCircle2,
                },
                {
                  step: "03",
                  title: "Monitor & Certify MRV",
                  body: "Sentinel-2 before/after NDWI, NDVI, and water-spread deltas generate canonical SHA-256 MRV certificates and DPR exports.",
                  icon: ShieldCheck,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <GlassCard key={card.step} variant="dark" interactive className="h-full">
                    <div className="flex items-center justify-between mb-4">
                      <span className="font-display text-4xl text-rechargeLime">{card.step}</span>
                      <Icon className="w-5 h-5 text-cyanEnergy" aria-hidden="true" />
                    </div>
                    <h3 className="text-lg font-semibold text-inkLight mb-2">{card.title}</h3>
                    <p className="text-sm text-inkMuted leading-relaxed">{card.body}</p>
                  </GlassCard>
                );
              })}
            </div>
          </div>
        </section>

        {/* Before / After Slider with Clear Top Spacing */}
        <section className="py-20 px-4 sm:px-6 lg:pl-24 lg:pr-10">
          <div className="mx-auto max-w-[1440px] space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
                  RESTORATION OUTCOME
                </span>
                <h2 className="font-display text-4xl sm:text-5xl uppercase leading-none mt-1">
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

        <footer className="border-t border-white/10 py-10 px-4 sm:px-6 lg:pl-24 lg:pr-10 pb-28 lg:pb-12">
          <div className="mx-auto max-w-[1440px] flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-inkMuted">
            <div className="space-y-1 max-w-xl">
              <p className="font-mono text-inkLight uppercase tracking-wider">
                JALDRISHTI // Traditional Water Intelligence & Hydro-MRV
              </p>
              <p>
                Data sources: OpenStreetMap Overpass, Nominatim, NASA POWER, ISRIC SoilGrids v2, AWS
                Elevation Tiles (Terrarium), Copernicus Sentinel-2 L2A (Element84 Earth Search).
                Configurable planning assumptions & unit rates are disclosed in{" "}
                <Link href="/settings" className="text-cyanEnergy underline">
                  Settings
                </Link>
                .
              </p>
            </div>
            <div className="flex flex-wrap gap-4 font-mono">
              <Link href="/map" className="hover:text-inkLight">
                Map
              </Link>
              <Link href="/pipeline" className="hover:text-inkLight">
                Pipeline
              </Link>
              <Link href="/validate" className="hover:text-inkLight">
                Validate
              </Link>
              <a href="/media/ATTRIBUTION.md" className="hover:text-inkLight">
                Media Attribution
              </a>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
