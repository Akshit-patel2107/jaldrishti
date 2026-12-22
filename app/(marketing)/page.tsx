"use client";

import { ArrowRight, CheckCircle2, MapPin, ShieldCheck, Waves } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BeforeAfterSlider } from "@/components/data/BeforeAfterSlider";
import { IndiaHotspotMap, type DistrictHotspot } from "@/components/data/IndiaHotspotMap";
import { KpiTile } from "@/components/data/KpiTile";
import { GlassCard } from "@/components/glass/GlassCard";
import { GlassNav } from "@/components/glass/GlassNav";
import { ProvenanceBadge } from "@/components/glass/ProvenanceBadge";
import { VerticalDock } from "@/components/glass/VerticalDock";
import type { TopRecommendationData } from "@/components/hero/HeroRecommendationCard";
import { SplitWaterHero, type OverviewAggregates } from "@/components/hero/SplitWaterHero";
import { IndexChart, type ObservationPoint } from "@/components/monitor/IndexChart";
import { RechargeFlowSVG } from "@/components/schematic/RechargeFlowSVG";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { Skeleton } from "@/components/states/Skeleton";
import { formatCompactInr, formatNumber } from "@/lib/utils";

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
  aggregates: OverviewAggregates;
  topRecommendation: TopRecommendationData | null;
  hotspots: DistrictHotspot[];
  latestObservations: ObservationPoint[];
  latestValidations: ValidationFeedItem[];
}

export default function HomePage() {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/overview", { signal, cache: "no-store" });
      const json = (await res.json()) as OverviewPayload & { error?: { message?: string } };
      if (!res.ok) {
        setErrorMsg(json.error?.message ?? "Failed to load real overview metrics.");
        return;
      }
      setData(json);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setErrorMsg("Unable to reach /api/overview.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void loadOverview(ac.signal);
    return () => ac.abort();
  }, [loadOverview]);

  return (
    <div className="min-h-dvh bg-abyss text-inkLight">
      <GlassNav />
      <VerticalDock />

      <main>
        <SplitWaterHero
          aggregates={data?.aggregates ?? null}
          topRecommendation={data?.topRecommendation ?? null}
        />

        {/* SeaGuard-style Split-Waterline Band + Floating Wide Bento */}
        <section className="relative py-20 px-4 sm:px-6 lg:pl-28 lg:pr-10 overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-72 overflow-hidden pointer-events-none">
            <img
              src="/media/split-waterline.jpg"
              alt="Subsurface sunlight water ripples"
              className="w-full h-full object-cover opacity-35"
              loading="lazy"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(4,21,27,0.3) 0%, rgba(4,21,27,0.95) 90%)",
              }}
            />
            <p
              aria-hidden="true"
              className="font-display text-[clamp(4.5rem,14vw,13rem)] leading-none text-white/[0.06] tracking-widest text-center select-none pt-6"
            >
              RECHARGE
            </p>
          </div>

          <div className="relative z-10 mx-auto max-w-[1440px] space-y-6">
            {errorMsg ? (
              <ErrorState message={errorMsg} onRetry={() => void loadOverview()} />
            ) : null}

            {/* Real KPI Row */}
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-[144px]" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <KpiTile
                  label="OSM + Surveyed Sites"
                  value={data ? formatNumber(data.aggregates.totalStructures) : "0"}
                  sublabel={
                    data
                      ? `${data.aggregates.enrichedCount} enriched with climate/DEM`
                      : "Pending ingestion"
                  }
                  badge={
                    <ProvenanceBadge
                      source="POSTGRES/POSTGIS"
                      timestamp={data?.aggregates.lastExternalSyncAt}
                    />
                  }
                />
                <KpiTile
                  label="Validated Cohorts"
                  value={data ? formatNumber(data.aggregates.validatedCount) : "0"}
                  sublabel={
                    data
                      ? `${data.aggregates.scoredCount} ranked in district cohorts`
                      : "Field GPS + photo required"
                  }
                />
                <KpiTile
                  label="Projected Recharge"
                  value={
                    data && data.aggregates.scoredCount > 0
                      ? `${formatNumber(data.aggregates.totalRechargeM3Yr)} m3/yr`
                      : "—"
                  }
                  sublabel="SCS-CN + HSG infiltration model"
                />
                <KpiTile
                  label="Estimated Restoration Capex"
                  value={
                    data && data.aggregates.scoredCount > 0
                      ? formatCompactInr(data.aggregates.totalCostInr)
                      : "—"
                  }
                  sublabel={
                    data?.aggregates.avgCostPerM3Inr !== null && data?.aggregates.avgCostPerM3Inr !== undefined
                      ? `Mean ₹${data.aggregates.avgCostPerM3Inr.toFixed(1)} per m3/yr`
                      : "Cited CPWD/MGNREGA unit rates"
                  }
                />
              </div>
            )}

            {/* Wide Bento: Hotspot Map + Sentinel Time Series */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <GlassCard
                variant="dark"
                className="lg:col-span-5"
                header={
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-semibold">India District Hotspots</h2>
                    <Link
                      href="/map"
                      className="font-mono text-xs text-cyanEnergy hover:underline"
                    >
                      Open Map Explorer
                    </Link>
                  </div>
                }
              >
                <IndiaHotspotMap hotspots={data?.hotspots ?? []} />
              </GlassCard>

              <GlassCard
                variant="dark"
                className="lg:col-span-7"
                header={
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xl font-semibold">
                        Sentinel-2 L2A Spectral Telemetry
                      </h2>
                      <p className="text-xs text-inkMuted mt-0.5">
                        Real COG-window NDWI & NDVI observations across monitored water bodies
                      </p>
                    </div>
                    <ProvenanceBadge
                      source="EARTH SEARCH STAC"
                      timestamp={data?.latestObservations[0]?.acquiredAt ?? null}
                    />
                  </div>
                }
              >
                <IndexChart data={data?.latestObservations ?? []} />
              </GlassCard>
            </div>

            {/* Bottom Bento: Community Validations + Budget Optimizer CTA */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <GlassCard
                variant="dark"
                className="lg:col-span-7"
                header={
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-semibold">Community Ground-Truth Feed</h2>
                    <Link
                      href="/validate"
                      className="font-mono text-xs text-rechargeLime hover:underline"
                    >
                      Submit Field Validation
                    </Link>
                  </div>
                }
              >
                {data && data.latestValidations.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {data.latestValidations.map((v) => (
                      <Link
                        key={v.id}
                        href={`/waterbody/${v.waterBodyId}`}
                        className="flex gap-3 rounded-control bg-abyss/60 border border-white/10 p-3 hover:border-cyanEnergy transition-colors"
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
                          <p className="font-mono text-[11px] text-aqua">
                            {v.validatorName} ({v.role})
                          </p>
                          <p className="font-mono text-[10px] text-inkMuted tabular-metrics mt-0.5">
                            <MapPin className="w-3 h-3 inline mr-1" aria-hidden="true" />
                            {v.lat.toFixed(4)}, {v.lng.toFixed(4)} (±{v.gpsAccuracyM.toFixed(0)}m)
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

              <GlassCard
                variant="light"
                className="lg:col-span-5 flex flex-col justify-between"
                header={
                  <span className="font-mono text-xs uppercase tracking-widest text-teal">
                    0/1 Knapsack Budget Optimizer
                  </span>
                }
              >
                <div className="space-y-3">
                  <h2 className="font-display text-4xl leading-none uppercase text-darkText">
                    Maximise Recharge Per Rupee
                  </h2>
                  <p className="text-sm text-darkText/80">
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
          </div>
        </section>

        {/* 3-Step Hydrological Loop over Real Satellite Terrain */}
        <section className="relative py-20 px-4 sm:px-6 lg:pl-28 lg:pr-10 overflow-hidden border-t border-white/10">
          <img
            src="/media/satellite-terrain.jpg"
            alt="Satellite view of watershed terrain"
            className="absolute inset-0 w-full h-full object-cover opacity-20"
            loading="lazy"
          />
          <div className="relative z-10 mx-auto max-w-[1440px] space-y-10">
            <div className="max-w-2xl">
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
                TRANSPARENT METHODOLOGY
              </span>
              <h2 className="font-display text-5xl sm:text-6xl uppercase leading-none mt-2">
                Three Deterministic Stages
              </h2>
            </div>

            <div className="glass-dark rounded-panel p-6">
              <RechargeFlowSVG />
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
                  <GlassCard key={card.step} variant="dark" interactive>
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

        {/* Before / After Slider */}
        <section className="py-16 px-4 sm:px-6 lg:pl-28 lg:pr-10">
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
                className="font-mono text-xs text-rechargeLime hover:underline"
              >
                Start District Ingestion →
              </Link>
            </div>
            <BeforeAfterSlider />
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-white/10 py-10 px-4 sm:px-6 lg:pl-28 lg:pr-10 pb-24 lg:pb-12">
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
