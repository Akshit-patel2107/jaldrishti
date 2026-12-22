"use client";

import {
  Activity,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Download,
  Droplets,
  ExternalLink,
  Globe,
  Layers,
  Map as MapIcon,
  MessageSquareWarning,
  MoveHorizontal,
  Radar,
  Search,
  Settings,
  SlidersHorizontal,
  SplitSquareHorizontal,
  User,
  X,
} from "lucide-react";
import { useSession } from "next-auth/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AuthModal } from "@/components/glass/AuthModal";
import type {
  GlobeViewMode,
  HydroOverlayData,
  LayerVisibilityFlags,
  MapRuntimeConfig,
  SyncedMapCamera,
} from "@/components/map/CesiumGlobe";
import { CohortRadar } from "@/components/map/CohortRadar";
import { HistoricalComparisonSlider } from "@/components/map/HistoricalComparisonSlider";
import type { BasemapMode, MapWaterBodyItem } from "@/components/map/MapExplorer";
import { MapFiltersDrawer, type MapFiltersState } from "@/components/map/MapFiltersDrawer";
import { TypeDonutChart } from "@/components/map/TypeDonutChart";
import { WaterBodyThumbnail } from "@/components/map/WaterBodyThumbnail";
import { Skeleton } from "@/components/states/Skeleton";
import { formatCompactInr, formatNumber } from "@/lib/utils";

const MapExplorer = dynamic(
  () => import("@/components/map/MapExplorer").then((m) => m.MapExplorer),
  {
    ssr: false,
    loading: () => <Skeleton className="w-full h-full" />,
  }
);

const CesiumGlobe = dynamic(
  () => import("@/components/map/CesiumGlobe").then((m) => m.CesiumGlobe),
  {
    ssr: false,
    loading: () => <Skeleton className="w-full h-full" />,
  }
);

const RAIL_LINKS = [
  { href: "/", label: "Overview", icon: Compass },
  { href: "/map", label: "Map", icon: MapIcon, active: true },
  { href: "/detection", label: "Detect", icon: Radar },
  { href: "/pipeline", label: "Pipeline", icon: SlidersHorizontal },
  { href: "/validate", label: "Validate", icon: ClipboardCheck },
  { href: "/citizen", label: "Citizen", icon: MessageSquareWarning },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

const TYPE_CHIPS = ["ALL", "BAOLI", "TANK", "KUND", "POND", "RESERVOIR"] as const;

function MapCommandCenterInner() {
  const searchParams = useSearchParams();
  const { data: session } = useSession();

  const [filters, setFilters] = useState<MapFiltersState>({
    districtId: searchParams.get("districtId") ?? "",
    type: searchParams.get("type") ?? "",
    status: searchParams.get("status") ?? "",
    minScore: searchParams.get("minScore") ?? "",
    maxCost: searchParams.get("maxCost") ?? "",
    enrichmentComplete: searchParams.get("enrichmentComplete") ?? "",
    riskLevel: searchParams.get("riskLevel") ?? "",
    confidence: searchParams.get("confidence") ?? "",
  });
  const [basemap, setBasemap] = useState<BasemapMode>(
    (searchParams.get("basemap") as BasemapMode) || "SATELLITE"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("site"));

  const [items, setItems] = useState<MapWaterBodyItem[]>([]);
  const [districts, setDistricts] = useState<Array<{ id: string; name: string; state: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [discoverOpen, setDiscoverOpen] = useState(true);
  const [analyticsOpen, setAnalyticsOpen] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [layersPanelOpen, setLayersPanelOpen] = useState(false);
  const [radarTab, setRadarTab] = useState<"SITE" | "COHORT">("SITE");
  const [showKpiStrip, setShowKpiStrip] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [clockText, setClockText] = useState("--:-- IST");

  // 3D Cesium + Synchronized 2D MapLibre Intelligence States
  const [workspaceMode, setWorkspaceMode] = useState<"SPLIT" | "GLOBE_3D" | "MAP_2D">("SPLIT");
  const [viewMode, setViewMode] = useState<GlobeViewMode>("SATELLITE");
  const [verticalExaggeration, setVerticalExaggeration] = useState(1.6);
  const [layerFlags, setLayerFlags] = useState<LayerVisibilityFlags>({
    boundaries: true,
    catchment: true,
    cascades: true,
    encroachment: true,
    complaints: true,
  });
  const [mapConfig, setMapConfig] = useState<MapRuntimeConfig | null>(null);
  const [hydroData, setHydroData] = useState<HydroOverlayData | null>(null);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; altitudeM?: number } | null>({
    lat: 9.9252,
    lng: 78.1198,
    altitudeM: 22000,
  });
  const [historicalOpen, setHistoricalOpen] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const splitDraggingRef = useRef(false);
  const [syncedCamera, setSyncedCamera] = useState<SyncedMapCamera | null>({
    lat: 9.9252,
    lng: 78.1198,
    zoom: 11.4,
    bearing: 0,
    source: "2d",
  });
  const autoPickedMaduraiRef = useRef(false);

  const handleSplitPointerMove = useCallback((clientX: number) => {
    const el = splitContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.min(82, Math.max(18, pct)));
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/map/config", { cache: "no-store" });
        if (res.ok) setMapConfig((await res.json()) as MapRuntimeConfig);
      } catch {
        // fallback defaults in CesiumGlobe
      }
    })();
  }, []);

  useEffect(() => {
    if (viewMode === "TERRAIN") {
      setBasemap("TERRAIN");
      setLayerFlags((f) => ({ ...f, catchment: true, cascades: true }));
    } else if (viewMode === "INTELLIGENCE") {
      setBasemap("STANDARD");
      setLayerFlags({ catchment: true, cascades: true, encroachment: true, complaints: true });
    } else {
      setBasemap("SATELLITE");
    }
  }, [viewMode]);

  useEffect(() => {
    const update = () => {
      setClockText(
        `${new Date().toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
          hour12: false,
          hour: "2-digit",
          minute: "2-digit",
        })} IST`
      );
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  const fetchSites = useCallback(async (f: MapFiltersState, signal?: AbortSignal) => {
    setLoading(true);
    const qs = new URLSearchParams();
    qs.set("pageSize", "100");
    if (f.districtId) qs.set("districtId", f.districtId);
    if (f.type) qs.set("type", f.type);
    if (f.status) qs.set("status", f.status);
    if (f.minScore) qs.set("minScore", f.minScore);
    if (f.maxCost) qs.set("maxCost", f.maxCost);
    if (f.enrichmentComplete) qs.set("enrichmentComplete", f.enrichmentComplete);

    try {
      const res = await fetch(`/api/waterbodies?${qs.toString()}`, { signal, cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as {
          items?: MapWaterBodyItem[];
          districts?: Array<{ id: string; name: string; state: string }>;
        };
        setItems(json.items ?? []);
        const dList = json.districts ?? [];
        setDistricts(dList);
        if (!f.districtId && !autoPickedMaduraiRef.current) {
          const madurai = dList.find((d) => d.name.toLowerCase().includes("madurai"));
          if (madurai) {
            autoPickedMaduraiRef.current = true;
            setFilters((prev) => ({ ...prev, districtId: madurai.id }));
          }
        }
      }
    } catch {
      // clean empty state handles unpopulated datasets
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
    if (filters.status) qs.set("status", filters.status);
    if (filters.minScore) qs.set("minScore", filters.minScore);
    if (filters.maxCost) qs.set("maxCost", filters.maxCost);
    if (filters.enrichmentComplete) qs.set("enrichmentComplete", filters.enrichmentComplete);
    if (selectedId) qs.set("site", selectedId);
    if (basemap !== "SATELLITE") qs.set("basemap", basemap);
    const queryStr = qs.toString();
    if (typeof window !== "undefined") {
      const nextUrl = queryStr ? `/map?${queryStr}` : "/map";
      if (window.location.pathname + window.location.search !== nextUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
    }

    return () => ac.abort();
  }, [filters, selectedId, basemap, fetchSites]);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (filters.districtId) qs.set("districtId", filters.districtId);
    void (async () => {
      try {
        const res = await fetch(`/api/gee/hydrosheds?${qs.toString()}`, { cache: "no-store" });
        if (res.ok) setHydroData((await res.json()) as HydroOverlayData);
      } catch {
        // non-fatal overlay refresh
      }
    })();
  }, [filters.districtId]);

  const handleSelectSite = useCallback((site: MapWaterBodyItem) => {
    setSelectedId(site.id);
    setFlyTarget({ lat: site.lat, lng: site.lng, altitudeM: 2200 });
  }, []);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((i) => {
      if (q) {
        const hit =
          i.name.toLowerCase().includes(q) ||
          i.districtName.toLowerCase().includes(q) ||
          (i.osmId ?? "").toLowerCase().includes(q) ||
          i.type.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (filters.riskLevel === "HIGH" && (i.encroachmentPct ?? 0) < 20) return false;
      if (
        filters.riskLevel === "MODERATE" &&
        ((i.encroachmentPct ?? 0) < 5 || (i.encroachmentPct ?? 0) >= 20)
      ) {
        return false;
      }
      if (filters.riskLevel === "LOW" && (i.encroachmentPct ?? 0) >= 5) return false;
      if (filters.confidence && (i.confidenceTag ?? "MODELLED_ESTIMATE") !== filters.confidence) {
        return false;
      }
      return true;
    });
  }, [items, searchQuery, filters.riskLevel, filters.confidence]);

  const selectedSite = useMemo(
    () => filteredItems.find((i) => i.id === selectedId) ?? filteredItems[0] ?? null,
    [filteredItems, selectedId]
  );

  const cohortStats = useMemo(() => {
    const scored = filteredItems.filter((i) => i.latestScore !== null);
    const totalRecharge = scored.reduce((a, b) => a + (b.latestScore?.rechargeM3Yr ?? 0), 0);
    const totalCost = scored.reduce((a, b) => a + (b.latestScore?.costInr ?? 0), 0);
    const avgCostPerM3 = totalRecharge > 0 ? totalCost / totalRecharge : 0;
    const validatedCount = filteredItems.filter((i) =>
      ["VALIDATED", "VERIFIED", "PLANNED", "RESTORING", "RESTORED", "MONITORING"].includes(i.status)
    ).length;
    const monitoringCount = filteredItems.filter((i) => i.status === "MONITORING").length;
    const highPriorityCount = scored.filter((i) => (i.latestScore?.compositeScore ?? 0) >= 70).length;

    const n = Math.max(1, scored.length);
    const avgScores = {
      rechargePotentialScore:
        scored.reduce((a, b) => a + (b.latestScore?.rechargePotentialScore ?? 0), 0) / n,
      costEfficiencyScore:
        scored.reduce((a, b) => a + (b.latestScore?.costEfficiencyScore ?? 0), 0) / n,
      feasibilityScore:
        scored.reduce((a, b) => a + (b.latestScore?.feasibilityScore ?? 0), 0) / n,
      communityScore: scored.reduce((a, b) => a + (b.latestScore?.communityScore ?? 0), 0) / n,
      encroachmentRiskScore:
        scored.reduce((a, b) => a + (b.latestScore?.encroachmentRiskScore ?? 0), 0) / n,
    };

    const avgRainfall =
      filteredItems.filter((i) => i.rainfallMmYr !== null).length > 0
        ? filteredItems.reduce((a, b) => a + (b.rainfallMmYr ?? 0), 0) /
          filteredItems.filter((i) => i.rainfallMmYr !== null).length
        : null;

    const byTypeMap = new Map<string, number>();
    for (const s of filteredItems) {
      const val = s.latestScore?.rechargeM3Yr ?? s.areaM2;
      byTypeMap.set(s.type, (byTypeMap.get(s.type) ?? 0) + val);
    }
    const typeBreakdown = Array.from(byTypeMap.entries())
      .map(([type, value]) => ({ type, value }))
      .sort((a, b) => b.value - a.value);

    return {
      totalRecharge,
      totalCost,
      avgCostPerM3,
      validatedCount,
      monitoringCount,
      highPriorityCount,
      avgScores,
      avgRainfall,
      typeBreakdown,
    };
  }, [filteredItems]);

  const activeFilterCount = [
    filters.districtId,
    filters.type,
    filters.status,
    filters.minScore,
    filters.maxCost,
    filters.enrichmentComplete,
    filters.riskLevel,
    filters.confidence,
  ].filter(Boolean).length;

  function handleExportCsv() {
    const header = "ID,Name,Type,District,State,Lat,Lng,AreaM2,CompositeScore,RechargeM3Yr,CostINR";
    const rows = filteredItems.map((i) =>
      [
        i.id,
        `"${i.name.replace(/"/g, '""')}"`,
        i.type,
        `"${i.districtName}"`,
        `"${i.state}"`,
        i.lat,
        i.lng,
        i.areaM2,
        i.latestScore?.compositeScore ?? "",
        i.latestScore?.rechargeM3Yr ?? "",
        i.latestScore?.costInr ?? "",
      ].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jaldrishti-map-view.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-abyss text-inkLight">
      {/* Dual-Engine Workspace: Cesium 3D Globe + Synchronized MapLibre 2D with Draggable Curtain */}
      <div
        ref={splitContainerRef}
        onPointerMove={(e) => {
          if (splitDraggingRef.current) handleSplitPointerMove(e.clientX);
        }}
        onPointerUp={() => {
          splitDraggingRef.current = false;
        }}
        className="absolute inset-0 z-0"
      >
        {workspaceMode !== "GLOBE_3D" ? (
          <div
            className={
              workspaceMode === "SPLIT"
                ? "absolute inset-x-0 bottom-0 h-1/2 lg:h-full lg:inset-0 z-0"
                : "absolute inset-0 z-0"
            }
          >
            <MapExplorer
              items={filteredItems}
              selectedId={selectedSite?.id ?? null}
              basemap={basemap}
              onBasemapChange={setBasemap}
              onSelect={handleSelectSite}
              hydroData={hydroData}
              layerFlags={layerFlags}
              flyTarget={flyTarget}
              syncedCamera={syncedCamera}
              onCameraSync={setSyncedCamera}
              cartoApiKey={mapConfig?.cartoApiKey ?? null}
            />
          </div>
        ) : null}

        {workspaceMode !== "MAP_2D" ? (
          <div
            style={
              workspaceMode === "SPLIT"
                ? { clipPath: `inset(0 ${100 - splitPct}% 0 0)` }
                : undefined
            }
            className={
              workspaceMode === "SPLIT"
                ? "absolute inset-x-0 top-0 h-1/2 lg:h-full lg:inset-0 z-10 border-b lg:border-b-0 border-[#B9D9CC]"
                : "absolute inset-0 z-10"
            }
          >
            <CesiumGlobe
              items={filteredItems}
              selectedId={selectedSite?.id ?? null}
              viewMode={viewMode}
              verticalExaggeration={verticalExaggeration}
              mapConfig={mapConfig}
              hydroData={hydroData}
              layerFlags={layerFlags}
              flyTarget={flyTarget}
              onSelect={handleSelectSite}
              basemap={basemap}
              isSplitMode={workspaceMode === "SPLIT"}
              syncedCamera={syncedCamera}
              onCameraSync={setSyncedCamera}
            />
          </div>
        ) : null}

        {workspaceMode === "SPLIT" ? (
          <>
            {/* Desktop Draggable Split Curtain Slider */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Adjust 3D Cesium and 2D MapLibre split divider"
              aria-valuenow={Math.round(splitPct)}
              aria-valuemin={18}
              aria-valuemax={82}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") setSplitPct((p) => Math.max(18, p - 4));
                if (e.key === "ArrowRight") setSplitPct((p) => Math.min(82, p + 4));
              }}
              onPointerDown={(e) => {
                splitDraggingRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                handleSplitPointerMove(e.clientX);
              }}
              style={{ left: `${splitPct}%` }}
              className="hidden lg:flex absolute inset-y-0 z-20 -translate-x-1/2 w-5 cursor-ew-resize items-center justify-center group"
            >
              <div className="h-full w-0.5 bg-[#FFFFFF] shadow-[0_0_12px_rgba(30,47,42,0.55)]" />
              <div className="absolute w-9 h-9 rounded-full bg-[#344B45] border-2 border-[#E9B94D] text-[#F5F8F2] shadow-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                <MoveHorizontal className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>

            {/* Aligned Pane Identifier Pills */}
            <div className="pointer-events-none hidden xl:flex items-center gap-2 absolute top-[128px] right-[352px] z-20 rounded-full bg-[#1E2F2A]/85 border border-[#B9D9CC]/35 px-3 py-1 font-mono text-[10px] text-[#DCEBDD]">
              <span className="w-2 h-2 rounded-full bg-[#398B78]" />
              <span>2D MAPLIBRE · ANALYTICAL GIS</span>
            </div>
          </>
        ) : null}
      </div>

      {/* Mode Switcher + 3D Terrain Vertical Exaggeration Controls */}
      <div className="hidden lg:flex items-center gap-1.5 absolute top-20 left-1/2 -translate-x-1/2 z-30 glass-dark rounded-full px-2.5 py-1.5 font-mono text-[11px] whitespace-nowrap">
        {(
          [
            { id: "SATELLITE", label: "Satellite" },
            { id: "TERRAIN", label: "3D Terrain" },
            { id: "INTELLIGENCE", label: "Intelligence" },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setViewMode(m.id)}
            className={`px-3 py-1 rounded-full transition-colors whitespace-nowrap ${
              viewMode === m.id
                ? "bg-rechargeLime text-darkText font-bold"
                : "text-inkMuted hover:text-inkLight"
            }`}
          >
            {m.label}
          </button>
        ))}

        {viewMode === "TERRAIN" ? (
          <label className="flex items-center gap-2 pl-2 border-l border-white/15 text-[10px] text-aqua">
            <span>Exag {verticalExaggeration.toFixed(1)}x</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.1}
              value={verticalExaggeration}
              onChange={(e) => setVerticalExaggeration(Number(e.target.value))}
              aria-label="Terrain Vertical Exaggeration"
              className="w-20 accent-rechargeLime"
            />
          </label>
        ) : null}

        <div className="relative flex items-center gap-1 pl-2 border-l border-white/15">
          {(
            [
              { id: "SPLIT", label: "Split", icon: SplitSquareHorizontal },
              { id: "GLOBE_3D", label: "3D", icon: Globe },
              { id: "MAP_2D", label: "2D", icon: MapIcon },
            ] as const
          ).map((w) => {
            const Icon = w.icon;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setWorkspaceMode(w.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full ${
                  workspaceMode === w.id
                    ? "bg-cyanEnergy text-darkText font-semibold"
                    : "text-inkMuted hover:text-inkLight"
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{w.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            aria-label="Toggle GIS Layers Panel"
            onClick={() => setLayersPanelOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full ml-1 ${
              layersPanelOpen ? "bg-rechargeLime text-darkText font-bold" : "text-aqua hover:text-inkLight"
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>Layers</span>
          </button>

          {layersPanelOpen ? (
            <div className="absolute right-0 top-11 w-56 glass-dark rounded-panel p-3 space-y-2 border border-white/20 text-[11px] font-mono z-50">
              <p className="text-[10px] uppercase tracking-widest text-aqua">Intelligence Layers</p>
              {(
                [
                  { key: "boundaries", label: "Water-Body Boundaries" },
                  { key: "catchment", label: "D8 Catchment Basins" },
                  { key: "cascades", label: "Tank Cascade Links" },
                  { key: "encroachment", label: "Encroachment Buffers" },
                  { key: "complaints", label: "Citizen Complaints" },
                ] as const
              ).map((item) => (
                <label key={item.key} className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-inkLight">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={layerFlags[item.key] !== false}
                    onChange={(e) =>
                      setLayerFlags((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="accent-rechargeLime"
                  />
                </label>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Top Floating Bar */}
      <header className="absolute top-3 inset-x-3 lg:inset-x-4 z-40 h-14 sm:h-16 glass-dark rounded-full px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
        <Link href="/" className="flex items-center gap-2 shrink-0 min-w-0">
          <span className="w-8 h-8 rounded-full bg-cyanEnergy/20 border border-cyanEnergy/45 flex items-center justify-center shrink-0">
            <Droplets className="w-4 h-4 text-cyanEnergy" />
          </span>
          <div className="leading-none hidden sm:block">
            <span className="font-display text-xl tracking-wider text-inkLight">JALDRISHTI</span>
            <span className="block font-mono text-[9px] text-aqua tracking-widest uppercase">
              HYDRO-MRV INDIA
            </span>
          </div>
        </Link>

        <div className="relative flex-1 max-w-md min-w-0">
          <Search className="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search water body, district, OSM ID"
            placeholder="Search district, water body, OSM ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[40px] rounded-full bg-abyss/80 border border-white/15 pl-9 pr-3 text-xs text-inkLight placeholder:text-inkMuted/60 focus:border-cyanEnergy focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            suppressHydrationWarning
            className="hidden xl:inline-flex font-mono text-[11px] text-aqua bg-abyss/75 border border-white/10 rounded-full px-3 py-1.5"
          >
            {clockText}
          </span>

          <button
            type="button"
            onClick={() => setShowKpiStrip((v) => !v)}
            className={`hidden md:inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-xs font-mono ${
              showKpiStrip
                ? "border-rechargeLime/50 bg-rechargeLime/15 text-rechargeLime"
                : "border-white/15 bg-panel/80 text-inkLight"
            }`}
          >
            KPI Strip
          </button>

          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-panel/80 border border-white/15 px-3 text-xs font-mono text-inkLight hover:border-cyanEnergy"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyanEnergy" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 ? (
              <span className="rounded-full bg-rechargeLime text-darkText px-1.5 text-[10px] font-bold">
                {activeFilterCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredItems.length === 0}
            className="hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-abyss/75 px-3 text-xs font-mono text-inkLight hover:border-cyanEnergy disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-aqua" />
            <span>Export CSV</span>
          </button>

          {session?.user ? (
            <span className="hidden sm:inline-flex min-h-[40px] items-center rounded-full bg-panel/85 border border-rechargeLime/35 px-3 font-mono text-[11px] text-rechargeLime">
              {session.user.role}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-rechargeLime text-darkText font-semibold text-xs px-3.5"
            >
              <User className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          )}
        </div>
      </header>

      {/* Left Slim Rail + Collapsible TERRA Discover Panel */}
      <aside className="hidden lg:flex absolute top-24 left-4 bottom-4 z-30 gap-3 pointer-events-none">
        <nav
          aria-label="Map Workspace Rail"
          className="pointer-events-auto w-14 glass-dark rounded-dock py-3 flex flex-col items-center justify-between shrink-0"
        >
          <div className="flex flex-col items-center gap-2">
            {RAIL_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  className={`w-10 h-10 rounded-control flex items-center justify-center transition-colors ${
                    "active" in item && item.active
                      ? "bg-rechargeLime text-darkText shadow-[0_0_20px_rgba(163,230,53,0.45)]"
                      : "text-inkMuted hover:text-inkLight hover:bg-white/10"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </Link>
              );
            })}
          </div>
          <button
            type="button"
            aria-label={discoverOpen ? "Collapse Discover Panel" : "Expand Discover Panel"}
            onClick={() => setDiscoverOpen((v) => !v)}
            className="w-10 h-10 rounded-control border border-white/15 flex items-center justify-center text-aqua hover:bg-white/10"
          >
            {discoverOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </nav>

        {discoverOpen ? (
          <div className="pointer-events-auto w-[272px] glass-dark rounded-panel p-3.5 flex flex-col gap-2.5 overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <h1 className="font-semibold text-sm text-inkLight">Discover Water Bodies</h1>
              <span className="rounded-full bg-panel border border-cyanEnergy/35 px-2.5 py-0.5 font-mono text-[11px] text-aqua tabular-metrics">
                {filteredItems.length}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TYPE_CHIPS.map((t) => {
                const active = (t === "ALL" && !filters.type) || filters.type === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setFilters({ ...filters, type: t === "ALL" ? "" : t })}
                    className={`px-2.5 py-1 rounded-full font-mono text-[10px] uppercase transition-colors ${
                      active
                        ? "bg-rechargeLime text-darkText font-bold"
                        : "bg-abyss/70 border border-white/10 text-inkMuted hover:text-inkLight"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>

            <div className="rounded-control bg-abyss/70 border border-white/10 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between font-mono text-[10px] text-aqua uppercase">
                <span>Active Region</span>
                <span>NASA POWER / SOIL</span>
              </div>
              <p className="font-semibold text-inkLight truncate">
                {selectedSite
                  ? `${selectedSite.districtName}, ${selectedSite.state}`
                  : districts[0]
                    ? `${districts[0].name}, ${districts[0].state}`
                    : "All Ingested Districts"}
              </p>
              <p className="font-mono text-[11px] text-inkMuted tabular-metrics">
                Rain:{" "}
                {cohortStats.avgRainfall !== null
                  ? `${cohortStats.avgRainfall.toFixed(0)} mm/yr`
                  : "Pending"}{" "}
                • HSG {selectedSite?.soilHsg ?? "—"}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto scrollbar-none space-y-2 pr-0.5">
              <p className="font-mono text-[10px] uppercase tracking-widest text-inkMuted">
                Top Ranked Near You
              </p>
              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : filteredItems.length === 0 ? (
                <p className="text-xs text-inkMuted py-4">
                  No structures match current filters.
                </p>
              ) : (
                filteredItems.slice(0, 24).map((site) => {
                  const isSel = selectedSite?.id === site.id;
                  return (
                    <button
                      key={site.id}
                      type="button"
                      onClick={() => handleSelectSite(site)}
                      className={`w-full text-left rounded-control p-2.5 flex items-center gap-2.5 border transition-colors ${
                        isSel
                          ? "bg-panel/90 border-rechargeLime/60"
                          : "bg-abyss/60 border-white/10 hover:border-cyanEnergy/50"
                      }`}
                    >
                      <WaterBodyThumbnail site={site} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-inkLight truncate">{site.name}</p>
                        <p className="font-mono text-[10px] text-inkMuted truncate">
                          {site.type} • {site.districtName}
                        </p>
                        <p className="font-mono text-[10px] text-aqua tabular-metrics mt-0.5">
                          {site.latestScore
                            ? `Score ${site.latestScore.compositeScore.toFixed(0)} • ₹${site.latestScore.costPerM3Inr.toFixed(1)}/m3`
                            : `${formatNumber(site.areaM2)} m2 • Survey pending`}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : null}
      </aside>

      {/* Right Single Cohesive PlainGIS + Network Planner Analytics Card */}
      <aside className="hidden xl:flex flex-col gap-2 absolute top-24 right-4 z-30 w-[300px] pointer-events-none">
        <div className="pointer-events-auto flex justify-end">
          <button
            type="button"
            onClick={() => setAnalyticsOpen((v) => !v)}
            className="glass-dark rounded-full px-3.5 py-1.5 font-mono text-[11px] text-aqua hover:border-cyanEnergy flex items-center gap-1.5"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{analyticsOpen ? "Hide Analytics" : "Show Analytics"}</span>
          </button>
        </div>

        {analyticsOpen ? (
          <div className="pointer-events-auto glass-dark rounded-panel p-4 space-y-4 max-h-[calc(100dvh-300px)] overflow-y-auto scrollbar-none">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-widest text-aqua">
                  PlainGIS // Cohort & Site
                </p>
                <h2 className="text-sm font-semibold text-inkLight truncate">
                  {selectedSite ? selectedSite.name : `${filteredItems.length} Filtered Sites`}
                </h2>
              </div>
              <span className="rounded-full bg-panel border border-white/15 px-2.5 py-0.5 font-mono text-[10px] text-rechargeLime shrink-0">
                {selectedSite?.latestScore
                  ? `${selectedSite.latestScore.compositeScore.toFixed(0)}/100`
                  : "COHORT"}
              </span>
            </div>

            {/* Two Highlighted PlainGIS Bars */}
            <div className="space-y-2 text-xs font-mono">
              <div className="rounded-control bg-abyss/70 border border-white/10 p-2.5">
                <div className="flex justify-between mb-1">
                  <span className="text-inkMuted text-[11px]">Est. Recharge</span>
                  <span className="text-rechargeLime tabular-metrics font-semibold">
                    {formatNumber(
                      selectedSite?.latestScore?.rechargeM3Yr ?? cohortStats.totalRecharge
                    )}{" "}
                    m3/yr
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-rechargeLime w-4/5" />
                </div>
              </div>

              <div className="rounded-control bg-abyss/70 border border-white/10 p-2.5">
                <div className="flex justify-between mb-1">
                  <span className="text-inkMuted text-[11px]">Cost Efficiency</span>
                  <span className="text-cyanEnergy tabular-metrics font-semibold">
                    {selectedSite?.latestScore
                      ? `₹${selectedSite.latestScore.costPerM3Inr.toFixed(1)} / m3`
                      : cohortStats.avgCostPerM3 > 0
                        ? `₹${cohortStats.avgCostPerM3.toFixed(1)} / m3`
                        : "—"}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-cyanEnergy w-3/4" />
                </div>
              </div>
            </div>

            {/* Structure Type Donut */}
            <div className="pt-2 border-t border-white/10 space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-widest text-aqua">
                Recharge by Structure Type
              </p>
              <TypeDonutChart data={cohortStats.typeBreakdown} />
            </div>

            {/* Unclipped 5-Axis Cohort Radar */}
            <div className="pt-2 border-t border-white/10 space-y-1">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] uppercase tracking-widest text-aqua">
                  Cohort Comparison
                </p>
                <div className="inline-flex rounded-full bg-abyss/80 p-0.5 font-mono text-[10px]">
                  {(["SITE", "COHORT"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setRadarTab(tab)}
                      className={`px-2 py-0.5 rounded-full ${
                        radarTab === tab ? "bg-rechargeLime text-darkText font-bold" : "text-inkMuted"
                      }`}
                    >
                      {tab === "SITE" ? "Site" : "Cohort"}
                    </button>
                  ))}
                </div>
              </div>
              <CohortRadar
                selectedName={selectedSite?.name ?? null}
                selectedScores={selectedSite?.latestScore ?? null}
                cohortAvgScores={cohortStats.avgScores}
                showSite={radarTab === "SITE"}
              />
            </div>

            {/* 2x3 Cohort Impact Grid */}
            <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="rounded-control bg-abyss/70 p-2">
                <span className="text-[10px] text-inkMuted block">Total Recharge</span>
                <span className="text-rechargeLime font-semibold tabular-metrics">
                  {formatNumber(cohortStats.totalRecharge)} m3/yr
                </span>
              </div>
              <div className="rounded-control bg-abyss/70 p-2">
                <span className="text-[10px] text-inkMuted block">Est. Capex</span>
                <span className="text-inkLight font-semibold tabular-metrics">
                  {formatCompactInr(cohortStats.totalCost)}
                </span>
              </div>
              <div className="rounded-control bg-abyss/70 p-2">
                <span className="text-[10px] text-inkMuted block">Validated</span>
                <span className="text-aqua font-semibold tabular-metrics">
                  {cohortStats.validatedCount}
                </span>
              </div>
              <div className="rounded-control bg-abyss/70 p-2">
                <span className="text-[10px] text-inkMuted block">Priority ≥70</span>
                <span className="text-rechargeLime font-semibold tabular-metrics">
                  {cohortStats.highPriorityCount}
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Bottom Telemetry Strip integrated cleanly when Discover is collapsed */}
      {selectedSite && !discoverOpen ? (
        <div className="hidden lg:block absolute bottom-8 left-24 z-20 glass-dark rounded-card p-3.5 text-xs font-mono space-y-1">
          <p className="text-[10px] uppercase tracking-widest text-aqua">Site Telemetry</p>
          <p className="tabular-metrics text-inkLight">
            {selectedSite.lat.toFixed(5)}, {selectedSite.lng.toFixed(5)}
          </p>
          <p className="text-inkMuted tabular-metrics">
            Elev:{" "}
            {selectedSite.elevationM !== null && selectedSite.elevationM !== undefined
              ? `${selectedSite.elevationM.toFixed(1)}m`
              : "DEM pending"}
          </p>
        </div>
      ) : null}

      {/* Centered Clean Empty State (Zero Leaking Left Edge) */}
      {!loading && filteredItems.length === 0 ? (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] max-w-[90vw] z-30 glass-dark rounded-panel p-6 text-center space-y-3 border border-cyanEnergy/35">
          <h2 className="text-base font-semibold text-inkLight">
            No water bodies for this filter
          </h2>
          <p className="text-xs text-inkMuted">
            Satellite and terrain basemaps remain interactive. Run a real district ingestion or
            clear filters.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <Link
              href="/detection"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-control bg-rechargeLime text-darkText font-semibold text-xs px-4"
            >
              Run District Ingestion <ArrowUpRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setFilters({
                  districtId: "",
                  type: "",
                  status: "",
                  minScore: "",
                  maxCost: "",
                  enrichmentComplete: "",
                });
              }}
              className="min-h-[44px] rounded-control border border-white/20 px-4 text-xs font-mono text-inkLight"
            >
              Clear Filters
            </button>
          </div>
        </div>
      ) : showKpiStrip ? (
        <div className="hidden lg:grid grid-cols-6 gap-2.5 absolute bottom-8 left-1/2 -translate-x-1/2 w-[min(760px,calc(100vw-720px))] z-30 glass-dark rounded-panel p-3">
          {[
            { k: "Mapped", v: String(filteredItems.length), c: "text-inkLight" },
            { k: "Recharge", v: `${formatNumber(cohortStats.totalRecharge)}`, c: "text-rechargeLime" },
            {
              k: "Avg ₹/m3",
              v: cohortStats.avgCostPerM3 > 0 ? `₹${cohortStats.avgCostPerM3.toFixed(1)}` : "—",
              c: "text-cyanEnergy",
            },
            { k: "Validated", v: String(cohortStats.validatedCount), c: "text-aqua" },
            { k: "Monitoring", v: String(cohortStats.monitoringCount), c: "text-inkLight" },
            { k: "Priority ≥70", v: String(cohortStats.highPriorityCount), c: "text-rechargeLime" },
          ].map((tile) => (
            <div key={tile.k} className="rounded-control bg-abyss/75 border border-white/10 p-2 font-mono">
              <span className="text-[9px] uppercase text-inkMuted block">{tile.k}</span>
              <span className={`text-sm font-semibold tabular-metrics ${tile.c}`}>{tile.v}</span>
            </div>
          ))}
        </div>
      ) : selectedSite ? (
        <div className="absolute inset-x-3 bottom-20 lg:bottom-8 lg:left-1/2 lg:-translate-x-1/2 lg:w-[min(640px,calc(100vw-650px))] z-30 glass-dark rounded-panel p-3.5 sm:p-4 border border-[#B9D9CC] flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 shadow-xl">
          <WaterBodyThumbnail site={selectedSite} size="md" />

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-inkLight truncate">{selectedSite.name}</h2>
              <button
                type="button"
                aria-label="Dismiss preview"
                onClick={() => setSelectedId(null)}
                className="p-1 text-inkMuted hover:text-inkLight sm:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="font-mono text-[11px] text-inkMuted truncate tabular-metrics">
              {selectedSite.type} • {selectedSite.districtName} • {selectedSite.lat.toFixed(4)}°N,{" "}
              {selectedSite.lng.toFixed(4)}°E
              {selectedSite.elevationM !== null && selectedSite.elevationM !== undefined
                ? ` • ${selectedSite.elevationM.toFixed(0)}m`
                : ""}
              {selectedSite.sourceUrl ? (
                <a
                  href={selectedSite.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-2 text-cyanEnergy hover:underline inline-flex items-center"
                >
                  OSM <ExternalLink className="w-2.5 h-2.5 ml-0.5" />
                </a>
              ) : null}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-metrics pt-0.5">
              <span className="text-rechargeLime">
                Score:{" "}
                {selectedSite.latestScore
                  ? selectedSite.latestScore.compositeScore.toFixed(1)
                  : "Pending"}
              </span>
              <span className="text-aqua">
                Area:{" "}
                {selectedSite.areaM2 > 0
                  ? `${(selectedSite.areaM2 / 10000).toFixed(2)} ha`
                  : selectedSite.lastWaterSpreadM2
                    ? `~${(selectedSite.lastWaterSpreadM2 / 10000).toFixed(2)} ha (S2)`
                    : "Point OSM"}
              </span>
              <span className="text-inkLight">
                {selectedSite.latestScore
                  ? `+${formatNumber(selectedSite.latestScore.rechargeM3Yr)} m3/yr (${formatCompactInr(selectedSite.latestScore.costInr)})`
                  : "Awaiting hydro score"}
              </span>
              <span className="text-cyanEnergy">
                NDWI:{" "}
                {selectedSite.lastNdwi !== null && selectedSite.lastNdwi !== undefined
                  ? selectedSite.lastNdwi.toFixed(2)
                  : "—"}
                {selectedSite.lastSentinelDate ? ` (${selectedSite.lastSentinelDate.slice(0, 10)})` : ""}
              </span>
              <span className="rounded-full bg-panel border border-white/15 px-2 py-0.5 text-[9px] text-aqua">
                {selectedSite.confidenceTag ??
                  (selectedSite.lastSentinelDate ? "OBSERVED_SATELLITE" : "MODELLED_ESTIMATE")}
              </span>
              <Link
                href="/cascade"
                className="rounded-full bg-abyss/80 border border-rechargeLime/35 px-2 py-0.5 text-[9px] text-rechargeLime hover:bg-panel"
              >
                Cascades: ↑{selectedSite.upstreamCount ?? 0} → ↓{selectedSite.downstreamCount ?? 0}
              </Link>
            </div>
          </div>

          <div className="flex sm:flex-col gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setHistoricalOpen(true)}
              className="min-h-[34px] flex-1 inline-flex items-center justify-center rounded-control border border-rechargeLime/50 bg-panel/80 text-rechargeLime font-mono text-[10px] px-2.5 uppercase hover:bg-panel"
            >
              Historical GEE/S2
            </button>
            <Link
              href={`/waterbody/${selectedSite.id}`}
              prefetch={false}
              className="min-h-[34px] flex-1 inline-flex items-center justify-center rounded-control bg-rechargeLime text-darkText font-semibold text-[11px] px-3 uppercase"
            >
              Inspect
            </Link>
            <Link
              href={`/validate?waterBodyId=${selectedSite.id}`}
              className="min-h-[34px] flex-1 inline-flex items-center justify-center rounded-control border border-white/20 text-inkLight font-mono text-[11px] px-3 uppercase hover:border-cyanEnergy"
            >
              Validate
            </Link>
          </div>
        </div>
      ) : null}

      {/* Persistent Google Maps / Open Datasets Compliance & Attribution Bar */}
      <footer className="hidden lg:flex items-center justify-between px-4 py-1 absolute bottom-0 inset-x-0 z-20 bg-[#344B45]/95 border-t border-[#B9D9CC]/25 font-mono text-[10px] text-[#DCEBDD] pointer-events-none">
        <span>
          © Google Maps Platform • © OpenStreetMap contributors • © CARTO Basemaps • Copernicus
          Sentinel-2 • JRC GSW 1.4 • WWF HydroSHEDS • NASA POWER • ISRIC SoilGrids
        </span>
        <span className="text-[#E9B94D]">
          Pilot Center: 9.9252°N, 78.1198°E (Madurai) • Data Tags: OBSERVED_SATELLITE / MODELLED_ESTIMATE
        </span>
      </footer>

      <HistoricalComparisonSlider
        open={historicalOpen}
        onClose={() => setHistoricalOpen(false)}
        waterBodyId={selectedSite?.id}
        siteName={selectedSite?.name ?? "Madurai Pilot Tank Basin"}
        lat={selectedSite?.lat ?? 9.9252}
        lng={selectedSite?.lng ?? 78.1198}
        areaM2={selectedSite?.areaM2 ?? 25000}
      />

      {/* Mobile Bottom Safe-Area Dock */}
      <nav
        aria-label="Mobile Map Dock"
        className="lg:hidden fixed bottom-2 inset-x-2 z-40 glass-dark rounded-full px-2 py-1 flex items-center justify-around"
      >
        {RAIL_LINKS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = "active" in item && item.active;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`min-w-[44px] min-h-[44px] rounded-full flex flex-col items-center justify-center gap-0.5 px-2 ${
                active ? "bg-rechargeLime text-darkText" : "text-inkMuted"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="font-mono text-[9px] uppercase">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <MapFiltersDrawer
        open={filtersOpen}
        filters={filters}
        districts={districts}
        onChange={setFilters}
        onReset={() =>
          setFilters({
            districtId: "",
            type: "",
            status: "",
            minScore: "",
            maxCost: "",
            enrichmentComplete: "",
          })
        }
        onClose={() => setFiltersOpen(false)}
      />

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}

export default function MapCommandCenterPage() {
  return (
    <Suspense fallback={<Skeleton className="h-dvh w-screen" />}>
      <MapCommandCenterInner />
    </Suspense>
  );
}
