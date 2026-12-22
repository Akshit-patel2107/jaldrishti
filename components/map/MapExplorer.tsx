"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Compass, Layers, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type BasemapMode = "STANDARD" | "TERRAIN" | "SATELLITE";

export interface MapWaterBodyItem {
  id: string;
  osmId?: string | null;
  sourceUrl?: string;
  name: string;
  localName?: string | null;
  type: string;
  status: string;
  districtId: string;
  districtName: string;
  state: string;
  lat: number;
  lng: number;
  areaM2: number;
  elevationM?: number | null;
  rainfallMmYr?: number | null;
  soilHsg?: string | null;
  siltationPct?: number | null;
  encroachmentPct?: number | null;
  communityDependency?: number | null;
  lastSentinelDate?: string | null;
  lastNdwi?: number | null;
  lastWaterSpreadM2?: number | null;
  latestScore: {
    compositeScore: number;
    rechargeM3Yr: number;
    costInr: number;
    costPerM3Inr: number;
    rechargePotentialScore: number;
    costEfficiencyScore: number;
    feasibilityScore: number;
    communityScore: number;
    encroachmentRiskScore: number;
  } | null;
}

function buildBasemapStyle(mode: BasemapMode): import("maplibre-gl").StyleSpecification {
  const tilesByMode: Record<BasemapMode, string[]> = {
    STANDARD: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
    TERRAIN: ["https://tile.opentopomap.org/{z}/{x}/{y}.png"],
    SATELLITE: [
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    ],
  };

  return {
    version: 8,
    sources: {
      basemap: {
        type: "raster",
        tiles: tilesByMode[mode],
        tileSize: 256,
        maxzoom: 18,
      },
    },
    layers: [
      {
        id: "basemap-layer",
        type: "raster",
        source: "basemap",
        paint:
          mode === "STANDARD"
            ? {
                "raster-saturation": -0.4,
                "raster-brightness-max": 0.68,
                "raster-contrast": 0.18,
              }
            : mode === "TERRAIN"
              ? {
                  "raster-saturation": -0.25,
                  "raster-brightness-max": 0.72,
                  "raster-contrast": 0.2,
                }
              : {
                  "raster-brightness-max": 0.84,
                  "raster-contrast": 0.1,
                },
      },
    ],
  };
}

export function MapExplorer({
  items,
  selectedId,
  basemap,
  onBasemapChange,
  onSelect,
}: {
  items: MapWaterBodyItem[];
  selectedId: string | null;
  basemap: BasemapMode;
  onBasemapChange: (mode: BasemapMode) => void;
  onSelect: (item: MapWaterBodyItem) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [webglError, setWebglError] = useState<string | null>(null);
  const [pitch3d, setPitch3d] = useState(false);
  const [showClusters, setShowClusters] = useState(true);
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(10);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let ro: ResizeObserver | null = null;

    void (async () => {
      try {
        const maplibregl = (await import("maplibre-gl")).default;
        if (cancelled) return;

        const first = items[0];
        const center: [number, number] = first ? [first.lng, first.lat] : [76.2, 26.8];

        const map = new maplibregl.Map({
          container,
          center,
          zoom: first ? 10.2 : 4.8,
          pitch: pitch3d ? 48 : 0,
          attributionControl: false,
          style: buildBasemapStyle(basemap),
        });

        map.on("zoomend", () => setZoomLevel(Math.round(map.getZoom() * 10) / 10));

        map.on("error", (ev) => {
          if (ev?.error && String(ev.error).toLowerCase().includes("webgl")) {
            setWebglError("WebGL unavailable in this browser; use the Discover list to inspect sites.");
          }
        });

        map.on("load", () => {
          if (cancelled) return;
          const features = items.map((item) => ({
            type: "Feature" as const,
            geometry: {
              type: "Point" as const,
              coordinates: [item.lng, item.lat],
            },
            properties: {
              id: item.id,
              name: item.name,
              type: item.type,
              score: item.latestScore?.compositeScore ?? -1,
              selected: item.id === selectedId ? 1 : 0,
            },
          }));

          map.addSource("waterbodies", {
            type: "geojson",
            data: { type: "FeatureCollection", features },
            cluster: showClusters,
            clusterMaxZoom: 13,
            clusterRadius: 42,
          });

          if (showClusters) {
            map.addLayer({
              id: "clusters",
              type: "circle",
              source: "waterbodies",
              filter: ["has", "point_count"],
              paint: {
                "circle-color": "#38BDF8",
                "circle-radius": ["step", ["get", "point_count"], 16, 15, 22, 50, 28],
                "circle-stroke-width": 2,
                "circle-stroke-color": "#04151B",
              },
            });

            map.addLayer({
              id: "cluster-count",
              type: "symbol",
              source: "waterbodies",
              filter: ["has", "point_count"],
              layout: {
                "text-field": ["get", "point_count_abbreviated"],
                "text-size": 12,
              },
              paint: { "text-color": "#04151B" },
            });
          }

          map.addLayer({
            id: "active-halo",
            type: "circle",
            source: "waterbodies",
            filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "selected"], 1]],
            paint: {
              "circle-color": "#A3E635",
              "circle-radius": 17,
              "circle-opacity": 0.3,
            },
          });

          map.addLayer({
            id: "unclustered-point",
            type: "circle",
            source: "waterbodies",
            filter: ["!", ["has", "point_count"]],
            paint: {
              "circle-color": [
                "case",
                [">=", ["get", "score"], 70],
                "#A3E635",
                [">=", ["get", "score"], 40],
                "#38BDF8",
                [">=", ["get", "score"], 0],
                "#F59E0B",
                "#94A3B8",
              ],
              "circle-radius": ["case", ["==", ["get", "selected"], 1], 9, 7],
              "circle-stroke-width": 2,
              "circle-stroke-color": "#04151B",
            },
          });

          map.on("click", "unclustered-point", (e) => {
            const id = e.features?.[0]?.properties?.id as string | undefined;
            const found = items.find((i) => i.id === id);
            if (found) onSelectRef.current(found);
          });

          map.on("mouseenter", "unclustered-point", () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "unclustered-point", () => {
            map.getCanvas().style.cursor = "";
          });
        });

        ro = new ResizeObserver(() => map.resize());
        ro.observe(container);
        mapRef.current = map;
      } catch {
        setWebglError("MapLibre failed to initialize; use the Discover list.");
      }
    })();

    return () => {
      cancelled = true;
      ro?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [items, basemap, showClusters, pitch3d, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const found = items.find((i) => i.id === selectedId);
    if (found) {
      map.flyTo({ center: [found.lng, found.lat], zoom: Math.max(map.getZoom(), 12.5), essential: true });
    }
  }, [selectedId, items]);

  return (
    <div className="relative w-full h-full">
      {webglError ? (
        <div className="w-full h-full relative">
          <img
            src="/media/satellite-terrain.jpg"
            alt="Watershed satellite terrain"
            className="w-full h-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-abyss/60 flex items-center justify-center p-6 text-center">
            <p className="font-mono text-xs text-amber max-w-md">{webglError}</p>
          </div>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="w-full h-full bg-deep"
          aria-label="Interactive geospatial water body map"
        />
      )}

      {/* Bottom-Right TERRA EXPLORER Control Stack */}
      <div className="absolute right-4 bottom-24 lg:bottom-6 z-30 flex flex-col items-end gap-2">
        {layersMenuOpen ? (
          <div className="glass-dark rounded-card p-3 w-48 space-y-2 text-xs font-mono">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Cluster Markers</span>
              <input
                type="checkbox"
                checked={showClusters}
                onChange={(e) => setShowClusters(e.target.checked)}
                className="accent-rechargeLime"
              />
            </label>
            <div className="text-[10px] text-inkMuted pt-1 border-t border-white/10">
              Zoom: {zoomLevel}x
            </div>
          </div>
        ) : null}

        <div className="glass-dark rounded-card p-1.5 flex flex-col gap-1">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => mapRef.current?.zoomIn()}
            className="w-10 h-10 rounded-control flex items-center justify-center hover:bg-white/10"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => mapRef.current?.zoomOut()}
            className="w-10 h-10 rounded-control flex items-center justify-center hover:bg-white/10"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Reset north"
            onClick={() => mapRef.current?.resetNorthPitch()}
            className="w-10 h-10 rounded-control flex items-center justify-center hover:bg-white/10"
          >
            <Compass className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Toggle 3D pitch"
            onClick={() => setPitch3d((v) => !v)}
            className={`w-10 h-10 rounded-control font-mono text-[11px] font-bold flex items-center justify-center ${
              pitch3d ? "bg-rechargeLime text-darkText" : "hover:bg-white/10"
            }`}
          >
            3D
          </button>
          <button
            type="button"
            aria-label="Layer visibility"
            onClick={() => setLayersMenuOpen((v) => !v)}
            className="w-10 h-10 rounded-control flex items-center justify-center hover:bg-white/10"
          >
            <Layers className="w-4 h-4" />
          </button>
        </div>

        <div className="glass-dark rounded-full p-1 flex items-center gap-1 font-mono text-[11px]">
          {(["STANDARD", "TERRAIN", "SATELLITE"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onBasemapChange(m)}
              className={`min-h-[34px] px-3 rounded-full transition-colors ${
                basemap === m
                  ? "bg-rechargeLime text-darkText font-semibold"
                  : "text-inkMuted hover:text-inkLight"
              }`}
            >
              {m === "STANDARD" ? "Standard" : m === "TERRAIN" ? "Terrain" : "Satellite"}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
