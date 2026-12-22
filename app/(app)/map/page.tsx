"use client";

import { ArrowUpRight, ExternalLink, MapPin, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import type { MapWaterBodyItem } from "@/components/map/MapExplorer";
import { MapFiltersDrawer, type MapFiltersState } from "@/components/map/MapFiltersDrawer";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { Skeleton } from "@/components/states/Skeleton";
import { formatCompactInr, formatNumber } from "@/lib/utils";

const MapExplorer = dynamic(
  () => import("@/components/map/MapExplorer").then((m) => m.MapExplorer),
  {
    ssr: false,
    loading: () => <Skeleton className="w-full h-[520px] lg:h-[620px] rounded-panel" />,
  }
);

function MapPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [filters, setFilters] = useState<MapFiltersState>({
    districtId: searchParams.get("districtId") ?? "",
    type: searchParams.get("type") ?? "",
    status: searchParams.get("status") ?? "",
    minScore: searchParams.get("minScore") ?? "",
    enrichmentComplete: searchParams.get("enrichmentComplete") ?? "",
  });

  const [items, setItems] = useState<MapWaterBodyItem[]>([]);
  const [districts, setDistricts] = useState<Array<{ id: string; name: string; state: string }>>([]);
  const [selected, setSelected] = useState<MapWaterBodyItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchSites = useCallback(async (f: MapFiltersState, signal?: AbortSignal) => {
    setLoading(true);
    setErrorMsg(null);
    const qs = new URLSearchParams();
    qs.set("pageSize", "100");
    if (f.districtId) qs.set("districtId", f.districtId);
    if (f.type) qs.set("type", f.type);
    if (f.status) qs.set("status", f.status);
    if (f.minScore) qs.set("minScore", f.minScore);
    if (f.enrichmentComplete) qs.set("enrichmentComplete", f.enrichmentComplete);

    try {
      const res = await fetch(`/api/waterbodies?${qs.toString()}`, { signal, cache: "no-store" });
      const json = (await res.json()) as {
        items?: MapWaterBodyItem[];
        districts?: Array<{ id: string; name: string; state: string }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorMsg(json.error?.message ?? "Failed to fetch water bodies.");
        return;
      }
      setItems(json.items ?? []);
      setDistricts(json.districts ?? []);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setErrorMsg("Network error loading map water bodies.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void fetchSites(filters, ac.signal);

    const qs = new URLSearchParams();
    if (filters.districtId) qs.set("districtId", filters.districtId);
    if (filters.type) qs.set("type", filters.type);
    if (filters.status) qs.set("status", fUrlParam(filters.status));
    if (filters.minScore) qs.set("minScore", filters.minScore);
    if (filters.enrichmentComplete) qs.set("enrichmentComplete", filters.enrichmentComplete);
    const queryStr = qs.toString();
    router.replace(queryStr ? `/map?${queryStr}` : "/map", { scroll: false });

    return () => ac.abort();
  }, [filters, fetchSites, router]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
            02 // GEOSPATIAL EXPLORER
          </span>
          <h1 className="font-display text-5xl uppercase leading-none mt-1">
            Traditional Water Body Map
          </h1>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rechargeLime" /> Score ≥ 60
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-aqua" /> Scored
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber" /> Awaiting Survey
          </span>
        </div>
      </div>

      {errorMsg ? (
        <ErrorState message={errorMsg} onRetry={() => void fetchSites(filters)} />
      ) : null}

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <MapFiltersDrawer
          filters={filters}
          districts={districts}
          onChange={setFilters}
          onReset={() =>
            setFilters({
              districtId: "",
              type: "",
              status: "",
              minScore: "",
              enrichmentComplete: "",
            })
          }
        />

        <div className="flex-1 w-full relative">
          {loading ? (
            <Skeleton className="w-full h-[520px] lg:h-[620px] rounded-panel" />
          ) : (
            <MapExplorer
              items={items}
              selectedId={selected?.id ?? null}
              onSelect={(item) => setSelected(item)}
            />
          )}

          {selected ? (
            <div className="mt-4 lg:mt-0 lg:absolute lg:top-4 lg:right-4 lg:w-80 z-20 glass-dark rounded-card p-5 space-y-3 border border-cyanEnergy/40">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] uppercase text-aqua">
                    {selected.type} • {selected.status}
                  </span>
                  <h3 className="text-base font-semibold text-inkLight">{selected.name}</h3>
                  <p className="font-mono text-[11px] text-inkMuted">
                    {selected.districtName}, {selected.state}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close site summary"
                  onClick={() => setSelected(null)}
                  className="p-1.5 rounded-control hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="rounded-control bg-abyss/70 p-2">
                  <span className="text-inkMuted block text-[10px]">Area</span>
                  <span className="tabular-metrics">{formatNumber(selected.areaM2)} m2</span>
                </div>
                <div className="rounded-control bg-abyss/70 p-2">
                  <span className="text-inkMuted block text-[10px]">Composite</span>
                  <span className="text-rechargeLime tabular-metrics">
                    {selected.latestScore ? selected.latestScore.compositeScore.toFixed(1) : "Unscored"}
                  </span>
                </div>
                {selected.latestScore ? (
                  <>
                    <div className="rounded-control bg-abyss/70 p-2">
                      <span className="text-inkMuted block text-[10px]">Recharge</span>
                      <span className="tabular-metrics">
                        {formatNumber(selected.latestScore.rechargeM3Yr)} m3/yr
                      </span>
                    </div>
                    <div className="rounded-control bg-abyss/70 p-2">
                      <span className="text-inkMuted block text-[10px]">Est. Cost</span>
                      <span className="tabular-metrics">
                        {formatCompactInr(selected.latestScore.costInr)}
                      </span>
                    </div>
                  </>
                ) : null}
              </div>

              <Link
                href={`/waterbody/${selected.id}`}
                className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase"
              >
                Open Full Dossier <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          ) : null}
        </div>
      </div>

      {/* Keyboard-Accessible Site Directory Fallback */}
      <GlassCard variant="dark" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Accessible Site Directory ({items.length})</h2>
          <Link href="/detection" className="font-mono text-xs text-cyanEnergy hover:underline">
            Ingest More Districts →
          </Link>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<MapPin className="w-5 h-5" />}
            title="No water bodies match these filters"
            description="Adjust filters or run a district detection scan to populate real OSM structures."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {items.slice(0, 18).map((item) => (
              <div
                key={item.id}
                className="rounded-control bg-abyss/60 border border-white/10 p-3 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => setSelected(item)}
                  className="text-left min-w-0 flex-1 hover:text-cyanEnergy"
                >
                  <p className="text-sm font-semibold truncate">{item.name}</p>
                  <p className="font-mono text-[11px] text-inkMuted tabular-metrics">
                    {item.type} • {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                  </p>
                </button>
                <Link
                  href={`/waterbody/${item.id}`}
                  aria-label={`Open ${item.name} dossier`}
                  className="min-w-[38px] min-h-[38px] rounded-control bg-panel flex items-center justify-center text-aqua hover:text-inkLight shrink-0"
                >
                  <ExternalLink className="w-4 h-4" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}

function fUrlParam(v: string): string {
  return v;
}

export default function MapPage() {
  return (
    <Suspense fallback={<Skeleton className="w-full h-[600px] rounded-panel" />}>
      <MapPageInner />
    </Suspense>
  );
}
