"use client";

import { CheckCircle2, MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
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
import { ScrollChoreography } from "@/components/hero/ScrollChoreography";
import { SplitWaterHero, type OverviewAggregates } from "@/components/hero/SplitWaterHero";
import { IndexChart, type ObservationPoint } from "@/components/monitor/IndexChart";
import { SmoothScrollProvider } from "@/components/providers/SmoothScrollProvider";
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
  meta?: { total: number; dbConnected: boolean };
  aggregates: OverviewAggregates;
  topRecommendation: TopRecommendationData | null;
  hotspots: DistrictHotspot[];
  latestObservations: ObservationPoint[];
  latestValidations: ValidationFeedItem[];
  latestCertificates?: Array<{ certificateNo: string; sha256: string; waterBodyName: string }>;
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
      // Non-fatal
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

  return (
    <SmoothScrollProvider>
      <div className="min-h-dvh bg-abyss text-inkLight overflow-x-hidden">
        <GlassNav />
        <VerticalDock />

        <main>
          <SplitWaterHero aggregates={agg ?? null} />

          {/* Overlapping SeaGuard Frosted-Glass Bento */}
          <section className="relative -mt-16 pb-20 px-4 sm:px-6 lg:pl-24 lg:pr-10 z-20">
            <div className="mx-auto max-w-[1440px] space-y-6">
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
                      agg
                        ? `${agg.enrichedCount} enriched via NASA/SoilGrids/DEM`
                        : "OSM Overpass ingestion"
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
                      agg ? `${agg.scoredCount} ranked in district cohorts` : "Field GPS + photo"
                    }
                  />
                  <KpiTile
                    label="Restoration Capex"
                    value={agg && agg.scoredCount > 0 ? formatCompactInr(agg.totalCostInr) : "₹0"}
                    sublabel={
                      agg?.avgCostPerM3Inr !== null && agg?.avgCostPerM3Inr !== undefined
                        ? `Mean ₹${agg.avgCostPerM3Inr.toFixed(1)} per m3/yr`
                        : "Cited CPWD/MGNREGA unit rates"
                    }
                  />
                </div>
              )}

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

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 min-w-0">
                  <HeroRecommendationCard
                    recommendation={data?.topRecommendation ?? null}
                    mode="PRIORITISE"
                  />
                </div>

                <GlassCard
                  variant="dark"
                  className="lg:col-span-5 min-w-0 flex flex-col justify-between"
                  header={
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xl font-semibold">Community Ground-Truth</h2>
                      <Link
                        href="/validate"
                        className="font-mono text-xs text-rechargeLime hover:underline"
                      >
                        Validate →
                      </Link>
                    </div>
                  }
                >
                  {data && data.latestValidations.length > 0 ? (
                    <div className="space-y-3">
                      {data.latestValidations.slice(0, 3).map((v) => (
                        <Link
                          key={v.id}
                          href={`/waterbody/${v.waterBodyId}`}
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
                      title="No community validations synced yet"
                      description="Field validators and citizens can submit GPS-locked photos and complaint reports online or offline."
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
              </div>
            </div>
          </section>

          <ScrollChoreography
            aggregates={agg ?? null}
            topRec={data?.topRecommendation ?? null}
            certificates={data?.latestCertificates ?? []}
          />

          <footer className="border-t border-white/10 py-10 px-4 sm:px-6 lg:pl-24 lg:pr-10 pb-28 lg:pb-12">
            <div className="mx-auto max-w-[1440px] flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-inkMuted">
              <div className="space-y-1 max-w-xl">
                <p className="font-mono text-inkLight uppercase tracking-wider">
                  JALDRISHTI // Traditional Water Intelligence & Hydro-MRV
                </p>
                <p>
                  Sources: OpenStreetMap Overpass, Nominatim, NASA POWER, ISRIC SoilGrids v2, AWS
                  Terrarium DEM, Copernicus Sentinel-2 L2A, JRC Global Surface Water. Planning rates
                  & assumptions in{" "}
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
                <Link href="/complaints" className="hover:text-inkLight">
                  Complaints
                </Link>
                <Link href="/lost" className="hover:text-inkLight">
                  Lost Finder
                </Link>
                <Link href="/cascade" className="hover:text-inkLight">
                  Cascades
                </Link>
                <Link href="/lifecycle" className="hover:text-inkLight">
                  Lifecycle
                </Link>
                <Link href="/digital-twin" className="hover:text-inkLight">
                  Digital Twin
                </Link>
                <Link href="/impact" className="hover:text-inkLight">
                  Impact & CSR
                </Link>
                <Link href="/assistant" className="hover:text-inkLight">
                  GIS Assistant
                </Link>
                <a href="/media/ATTRIBUTION.md" className="hover:text-inkLight">
                  Media Attribution
                </a>
              </div>
            </div>
          </footer>
        </main>
      </div>
    </SmoothScrollProvider>
  );
}
