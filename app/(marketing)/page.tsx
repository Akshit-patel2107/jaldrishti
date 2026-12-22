"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { DistrictHotspot } from "@/components/data/IndiaHotspotMap";
import { GlassNav } from "@/components/glass/GlassNav";
import { VerticalDock } from "@/components/glass/VerticalDock";
import { AmbientGeospatialBackdrop } from "@/components/hero/AmbientGeospatialBackdrop";
import type { TopRecommendationData } from "@/components/hero/HeroRecommendationCard";
import {
  ScrollChoreography,
  type ValidationFeedItem,
} from "@/components/hero/ScrollChoreography";
import { SplitWaterHero, type OverviewAggregates } from "@/components/hero/SplitWaterHero";
import type { ObservationPoint } from "@/components/monitor/IndexChart";
import { SmoothScrollProvider } from "@/components/providers/SmoothScrollProvider";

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

  const agg = data?.aggregates ?? null;

  return (
    <SmoothScrollProvider>
      <div className="relative min-h-dvh bg-abyss text-inkLight overflow-x-hidden">
        <AmbientGeospatialBackdrop />
        <GlassNav />
        <VerticalDock />

        <main className="relative z-10">
          <SplitWaterHero aggregates={agg} />

          <ScrollChoreography
            aggregates={agg}
            topRec={data?.topRecommendation ?? null}
            hotspots={data?.hotspots ?? []}
            observations={data?.latestObservations ?? []}
            validations={data?.latestValidations ?? []}
            certificates={data?.latestCertificates ?? []}
            loading={loading}
          />

          <footer className="relative z-10 border-t border-white/10 py-10 px-4 sm:px-6 lg:pl-24 lg:pr-10 pb-28 lg:pb-12">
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
                <Link href="/detection" className="hover:text-inkLight">
                  Detect
                </Link>
                <Link href="/map" className="hover:text-inkLight">
                  Map
                </Link>
                <Link href="/pipeline" className="hover:text-inkLight">
                  Pipeline
                </Link>
                <Link href="/validate" className="hover:text-inkLight">
                  Validate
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
