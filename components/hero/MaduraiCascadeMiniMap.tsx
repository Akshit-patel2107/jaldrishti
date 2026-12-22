"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Layers, Loader2, MousePointerClick } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { HydroOverlayData } from "@/components/map/CesiumGlobe";
import type { MapWaterBodyItem } from "@/components/map/MapExplorer";

const MADURAI_BOUNDS: [[number, number], [number, number]] = [
  [77.78, 9.65],
  [78.48, 10.22],
];

export function MaduraiCascadeMiniMap({ items }: { items: MapWaterBodyItem[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const [hydroData, setHydroData] = useState<HydroOverlayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [wheelZoomEnabled, setWheelZoomEnabled] = useState(false);
  const [layers, setLayers] = useState({
    catchments: true,
    drainage: true,
    terrainSlope: false,
    settlements: true,
  });

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/gee/hydrosheds", { cache: "no-store" });
        if (res.ok && active) {
          setHydroData((await res.json()) as HydroOverlayData);
        }
      } catch {
        // Fallback gracefully to ingested OSM features
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    void (async () => {
      const maplibregl = (await import("maplibre-gl")).default;
      if (cancelled) return;

      const map = new maplibregl.Map({
        container,
        center: [78.1198, 9.9252],
        zoom: 11.2,
        minZoom: 9.5,
        maxZoom: 17,
        maxBounds: MADURAI_BOUNDS,
        renderWorldCopies: false,
        scrollZoom: false,
        pitchWithRotate: false,
        attributionControl: false,
        style: {
          version: 8,
          sources: {
            esri: {
              type: "raster",
              tiles: [
                "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
              ],
              tileSize: 256,
              maxzoom: 18,
            },
            topo: {
              type: "raster",
              tiles: ["https://tile.opentopomap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              maxzoom: 17,
            },
            osm: {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              maxzoom: 18,
            },
          },
          layers: [
            {
              id: "esri-satellite",
              type: "raster",
              source: "esri",
              paint: { "raster-brightness-max": 0.92, "raster-contrast": 0.08 },
            },
            {
              id: "topo-slope-overlay",
              type: "raster",
              source: "topo",
              layout: { visibility: "none" },
              paint: { "raster-opacity": 0.52 },
            },
            {
              id: "osm-settlements-overlay",
              type: "raster",
              source: "osm",
              paint: { "raster-opacity": 0.24 },
            },
          ],
        },
      });

      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

      map.on("load", () => {
        map.addSource("madurai-sites", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: items.slice(0, 120).map((s) => ({
              type: "Feature" as const,
              geometry:
                s.geometryGeoJson ?? ({
                  type: "Point" as const,
                  coordinates: [s.lng, s.lat],
                } as GeoJSON.Point),
              properties: {
                name: s.name,
                score: s.latestScore?.compositeScore ?? 35,
              },
            })),
          },
        });

        map.addLayer({
          id: "madurai-tanks-fill",
          type: "fill",
          source: "madurai-sites",
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: {
            "fill-color": "#398B78",
            "fill-opacity": 0.45,
          },
        });

        map.addLayer({
          id: "madurai-tanks-outline",
          type: "line",
          source: "madurai-sites",
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: {
            "line-color": "#E9B94D",
            "line-width": 1.6,
          },
        });

        map.addLayer({
          id: "madurai-tanks-pts",
          type: "circle",
          source: "madurai-sites",
          filter: ["==", ["geometry-type"], "Point"],
          paint: {
            "circle-radius": 5,
            "circle-color": "#E9B94D",
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#1E2F2A",
          },
        });

        map.addSource("madurai-catchments", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "madurai-catchments-line",
          type: "line",
          source: "madurai-catchments",
          paint: {
            "line-color": "#B9D9CC",
            "line-width": 1.5,
            "line-dasharray": [3, 2],
          },
        });

        map.addSource("madurai-drainage", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "madurai-drainage-line",
          type: "line",
          source: "madurai-drainage",
          paint: {
            "line-color": "#DCEBDD",
            "line-width": 2.4,
          },
        });
      });

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          map.resize();
        });
        resizeObserver.observe(container);
      }

      mapRef.current = map;
    })();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [items]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (wheelZoomEnabled) {
      map.scrollZoom.enable();
    } else {
      map.scrollZoom.disable();
    }
  }, [wheelZoomEnabled]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const cSrc = map.getSource("madurai-catchments") as import("maplibre-gl").GeoJSONSource | undefined;
    if (cSrc && hydroData?.catchmentGeoJson) {
      cSrc.setData(hydroData.catchmentGeoJson);
    }
    const dSrc = map.getSource("madurai-drainage") as import("maplibre-gl").GeoJSONSource | undefined;
    if (dSrc && hydroData?.drainageGeoJson) {
      dSrc.setData(hydroData.drainageGeoJson);
    }

    if (map.getLayer("madurai-catchments-line")) {
      map.setLayoutProperty(
        "madurai-catchments-line",
        "visibility",
        layers.catchments ? "visible" : "none"
      );
    }
    if (map.getLayer("madurai-drainage-line")) {
      map.setLayoutProperty(
        "madurai-drainage-line",
        "visibility",
        layers.drainage ? "visible" : "none"
      );
    }
    if (map.getLayer("topo-slope-overlay")) {
      map.setLayoutProperty(
        "topo-slope-overlay",
        "visibility",
        layers.terrainSlope ? "visible" : "none"
      );
    }
    if (map.getLayer("osm-settlements-overlay")) {
      map.setLayoutProperty(
        "osm-settlements-overlay",
        "visibility",
        layers.settlements ? "visible" : "none"
      );
    }
  }, [hydroData, layers]);

  const toggleChips = [
    { key: "catchments" as const, label: "Catchments (D8)" },
    { key: "drainage" as const, label: "Drainage & Cascades" },
    { key: "terrainSlope" as const, label: "Elevation / Slope" },
    { key: "settlements" as const, label: "Settlements" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#465850] mr-1">
            <Layers className="w-3.5 h-3.5 text-[#276B5B]" aria-hidden="true" />
            System Layers:
          </span>
          {toggleChips.map((c) => {
            const active = layers[c.key];
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={active}
                onClick={() => setLayers((prev) => ({ ...prev, [c.key]: !prev[c.key] }))}
                className={`min-h-[40px] rounded-full px-3.5 py-1.5 font-mono text-[11px] transition-colors border ${
                  active
                    ? "bg-[#344B45] text-[#F5F8F2] border-[#344B45]"
                    : "bg-[#FFFFFF] text-[#465850] border-[#B9D9CC] hover:border-[#276B5B]"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          {loading ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#465850]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#276B5B]" aria-hidden="true" />
              Loading D8 layers...
            </span>
          ) : null}
          <button
            type="button"
            aria-pressed={wheelZoomEnabled}
            onClick={() => setWheelZoomEnabled((v) => !v)}
            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[11px] border transition-colors ${
              wheelZoomEnabled
                ? "bg-[#276B5B] text-white border-[#276B5B]"
                : "bg-[#FFFFFF] text-[#465850] border-[#B9D9CC] hover:border-[#276B5B]"
            }`}
          >
            <MousePointerClick className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{wheelZoomEnabled ? "Wheel Zoom: On" : "Wheel Zoom: Off"}</span>
          </button>
        </div>
      </div>

      <div className="relative w-full h-[400px] sm:h-[480px] lg:h-[520px] rounded-panel overflow-hidden border border-[#B9D9CC] shadow-[0_16px_40px_rgba(30,47,42,0.08)] bg-[#344B45]">
        <div
          ref={containerRef}
          role="region"
          className="w-full h-full"
          aria-label="Interactive Madurai Tank Cascade Map"
        />

        <div className="pointer-events-none absolute bottom-3 left-3 right-12 z-10 inline-flex w-fit max-w-full items-center rounded-full bg-[#1E2F2A]/90 border border-[#B9D9CC]/30 px-3.5 py-1.5 font-mono text-[10px] text-[#DCEBDD] truncate">
          9.9252°N, 78.1198°E · Madurai Basin · Esri World Imagery + OSM + HydroSHEDS · Use +/− buttons to zoom
        </div>
      </div>
    </div>
  );
}
