"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as turf from "@turf/turf";
import { Compass, Hexagon, Layers, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type BasemapMode = "STANDARD" | "TERRAIN" | "SATELLITE";
export type ViewWorkspaceMode = "SATELLITE" | "TERRAIN" | "INTELLIGENCE";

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
  lastSentinelSceneId?: string | null;
  lastSentinelDate?: string | null;
  verifiedPhotoUrl?: string | null;
  verifiedAt?: string | null;
  lastNdwi?: number | null;
  lastWaterSpreadM2?: number | null;
  jrcHistoricalOccurrencePct?: number | null;
  jrcSeasonality?: number | null;
  geometryGeoJson?: GeoJSON.Geometry | null;
  confidenceTag?: "OBSERVED_SATELLITE" | "MODELLED_ESTIMATE" | "DEMO_DATA";
  cascadeCount?: number;
  upstreamCount?: number;
  downstreamCount?: number;
  complaintCount?: number;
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

function buildBasemapStyle(
  mode: BasemapMode,
  cartoApiKey?: string | null
): import("maplibre-gl").StyleSpecification {
  const cartoQs = cartoApiKey ? `?key=${encodeURIComponent(cartoApiKey)}` : "";
  const standardTiles = cartoApiKey
    ? [
        `https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png${cartoQs}`,
        `https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png${cartoQs}`,
        `https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png${cartoQs}`,
      ]
    : ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"];

  const tilesByMode: Record<BasemapMode, string[]> = {
    STANDARD: standardTiles,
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
                  "raster-contrast": 0.12,
                },
      },
    ],
  };
}

function buildHexGridGeoJson(items: MapWaterBodyItem[]) {
  if (items.length === 0) {
    return { type: "FeatureCollection" as const, features: [] };
  }
  const pts = turf.featureCollection(
    items.map((i) =>
      turf.point([i.lng, i.lat], {
        score: i.latestScore?.compositeScore ?? 30,
      })
    )
  );
  const [minX, minY, maxX, maxY] = turf.bbox(pts);
  const grid = turf.hexGrid(
    [minX - 0.04, minY - 0.04, maxX + 0.04, maxY + 0.04],
    2.5,
    { units: "kilometers" }
  );
  const populated: GeoJSON.Feature<GeoJSON.Polygon>[] = [];
  for (const cell of grid.features) {
    const inside = turf.pointsWithinPolygon(pts, cell);
    if (inside.features.length > 0) {
      const avgScore =
        inside.features.reduce((acc, f) => acc + Number(f.properties?.score ?? 30), 0) /
        inside.features.length;
      populated.push({
        ...cell,
        properties: {
          count: inside.features.length,
          avgScore,
        },
      });
    }
  }
  return { type: "FeatureCollection" as const, features: populated };
}

export function MapExplorer({
  items,
  selectedId,
  basemap,
  onBasemapChange,
  onSelect,
  hydroData,
  layerFlags,
  flyTarget,
  syncedCamera,
  onCameraSync,
  cartoApiKey,
}: {
  items: MapWaterBodyItem[];
  selectedId: string | null;
  basemap: BasemapMode;
  onBasemapChange: (mode: BasemapMode) => void;
  onSelect: (item: MapWaterBodyItem) => void;
  hydroData?: {
    drainageGeoJson?: GeoJSON.FeatureCollection;
    catchmentGeoJson?: GeoJSON.FeatureCollection;
    encroachmentGeoJson?: GeoJSON.FeatureCollection;
    complaints?: Array<{
      id: string;
      title: string;
      category: string;
      status: string;
      lat: number;
      lng: number;
    }>;
  } | null;
  layerFlags?: {
    boundaries?: boolean;
    catchment: boolean;
    cascades: boolean;
    encroachment: boolean;
    complaints: boolean;
  };
  flyTarget?: { lat: number; lng: number; altitudeM?: number } | null;
  syncedCamera?: { lat: number; lng: number; zoom: number; bearing: number; source: "2d" | "3d" } | null;
  onCameraSync?: (cam: { lat: number; lng: number; zoom: number; bearing: number; source: "2d" | "3d" }) => void;
  cartoApiKey?: string | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onCameraSyncRef = useRef(onCameraSync);
  onCameraSyncRef.current = onCameraSync;
  const syncingFromOutsideRef = useRef(false);
  const initialFlyTargetRef = useRef(flyTarget);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [pitch3d, setPitch3d] = useState(false);
  const [showClusters, setShowClusters] = useState(true);
  const [hexGridEnabled, setHexGridEnabled] = useState(true);
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(true);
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
        const initTarget = initialFlyTargetRef.current;
        const center: [number, number] = initTarget
          ? [initTarget.lng, initTarget.lat]
          : first
            ? [first.lng, first.lat]
            : [78.1198, 9.9252];

        const map = new maplibregl.Map({
          container,
          center,
          zoom: first ? 10.6 : 10.2,
          pitch: pitch3d ? 48 : 0,
          attributionControl: false,
          style: buildBasemapStyle(basemap, cartoApiKey),
        });

        map.on("zoomend", () => setZoomLevel(Math.round(map.getZoom() * 10) / 10));
        map.on("moveend", () => {
          if (syncingFromOutsideRef.current || !onCameraSyncRef.current) return;
          const c = map.getCenter();
          onCameraSyncRef.current({
            lat: c.lat,
            lng: c.lng,
            zoom: map.getZoom(),
            bearing: map.getBearing(),
            source: "2d",
          });
        });

        map.on("error", (ev) => {
          if (ev?.error && String(ev.error).toLowerCase().includes("webgl")) {
            setWebglError("WebGL unavailable in this browser; use the Discover list to inspect sites.");
          }
        });

        map.on("load", () => {
          if (cancelled) return;

          if (layerFlags?.boundaries !== false) {
            const polyFeatures = items
              .filter((i) => i.geometryGeoJson && i.geometryGeoJson.type === "Polygon")
              .map((i) => ({
                type: "Feature" as const,
                geometry: i.geometryGeoJson as GeoJSON.Polygon,
                properties: {
                  id: i.id,
                  name: i.name,
                  score: i.latestScore?.compositeScore ?? -1,
                  selected: i.id === selectedId ? 1 : 0,
                },
              }));
            if (polyFeatures.length > 0) {
              map.addSource("waterbody-polygons", {
                type: "geojson",
                data: { type: "FeatureCollection", features: polyFeatures },
              });
              map.addLayer({
                id: "waterbody-polygons-fill",
                type: "fill",
                source: "waterbody-polygons",
                paint: {
                  "fill-color": [
                    "case",
                    [">=", ["get", "score"], 70],
                    "#A3E635",
                    [">=", ["get", "score"], 40],
                    "#38BDF8",
                    [">=", ["get", "score"], 0],
                    "#F59E0B",
                    "#0EA5E9",
                  ],
                  "fill-opacity": ["case", ["==", ["get", "selected"], 1], 0.55, 0.28],
                },
              });
              map.addLayer({
                id: "waterbody-polygons-outline",
                type: "line",
                source: "waterbody-polygons",
                paint: {
                  "line-color": [
                    "case",
                    [">=", ["get", "score"], 70],
                    "#A3E635",
                    [">=", ["get", "score"], 40],
                    "#38BDF8",
                    "#5EEAD4",
                  ],
                  "line-width": ["case", ["==", ["get", "selected"], 1], 2.5, 1.2],
                },
              });
            }
          }

          if (layerFlags?.catchment && hydroData?.catchmentGeoJson?.features.length) {
            map.addSource("hydro-catchments", {
              type: "geojson",
              data: hydroData.catchmentGeoJson,
            });
            map.addLayer({
              id: "hydro-catchment-fill",
              type: "fill",
              source: "hydro-catchments",
              paint: { "fill-color": "#38BDF8", "fill-opacity": 0.14 },
            });
            map.addLayer({
              id: "hydro-catchment-line",
              type: "line",
              source: "hydro-catchments",
              paint: { "line-color": "#5EEAD4", "line-width": 1.5, "line-dasharray": [3, 2] },
            });
          }

          if (layerFlags?.encroachment && hydroData?.encroachmentGeoJson?.features.length) {
            map.addSource("hydro-encroach", {
              type: "geojson",
              data: hydroData.encroachmentGeoJson,
            });
            map.addLayer({
              id: "hydro-encroach-line",
              type: "line",
              source: "hydro-encroach",
              paint: { "line-color": "#F59E0B", "line-width": 2 },
            });
          }

          if (layerFlags?.cascades && hydroData?.drainageGeoJson?.features.length) {
            map.addSource("hydro-cascades", {
              type: "geojson",
              data: hydroData.drainageGeoJson,
            });
            map.addLayer({
              id: "hydro-cascades-line",
              type: "line",
              source: "hydro-cascades",
              paint: { "line-color": "#A3E635", "line-width": 3 },
            });
          }

          if (layerFlags?.complaints && hydroData?.complaints?.length) {
            map.addSource("hydro-complaints", {
              type: "geojson",
              data: {
                type: "FeatureCollection",
                features: hydroData.complaints.map((c) => ({
                  type: "Feature",
                  geometry: { type: "Point", coordinates: [c.lng, c.lat] },
                  properties: { title: c.title, category: c.category },
                })),
              },
            });
            map.addLayer({
              id: "hydro-complaints-pts",
              type: "circle",
              source: "hydro-complaints",
              paint: {
                "circle-color": "#EF4444",
                "circle-radius": 6,
                "circle-stroke-width": 2,
                "circle-stroke-color": "#FFFFFF",
              },
            });
          }

          if (hexGridEnabled && items.length > 0) {
            const hexGeo = buildHexGridGeoJson(items);
            map.addSource("hex-bins", { type: "geojson", data: hexGeo });
            map.addLayer({
              id: "hex-fill",
              type: "fill",
              source: "hex-bins",
              paint: {
                "fill-color": [
                  "case",
                  [">=", ["get", "avgScore"], 70],
                  "#A3E635",
                  [">=", ["get", "avgScore"], 40],
                  "#38BDF8",
                  "#F59E0B",
                ],
                "fill-opacity": 0.24,
              },
            });
            map.addLayer({
              id: "hex-outline",
              type: "line",
              source: "hex-bins",
              paint: {
                "line-color": "rgba(248, 250, 252, 0.35)",
                "line-width": 1,
              },
            });
          }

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
              "circle-radius": 18,
              "circle-opacity": 0.32,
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
  }, [items, basemap, cartoApiKey, showClusters, hexGridEnabled, pitch3d, selectedId, hydroData, layerFlags]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (selectedId) {
      const found = items.find((i) => i.id === selectedId);
      if (found) {
        syncingFromOutsideRef.current = true;
        map.flyTo({ center: [found.lng, found.lat], zoom: Math.max(map.getZoom(), 12.8), essential: true });
        setTimeout(() => {
          syncingFromOutsideRef.current = false;
        }, 900);
        return;
      }
    }
    if (flyTarget) {
      syncingFromOutsideRef.current = true;
      map.flyTo({
        center: [flyTarget.lng, flyTarget.lat],
        zoom: flyTarget.altitudeM && flyTarget.altitudeM < 5000 ? 13.2 : 11.2,
        essential: true,
      });
      setTimeout(() => {
        syncingFromOutsideRef.current = false;
      }, 900);
    }
  }, [selectedId, items, flyTarget]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !syncedCamera || syncedCamera.source !== "3d") return;
    syncingFromOutsideRef.current = true;
    map.jumpTo({
      center: [syncedCamera.lng, syncedCamera.lat],
      zoom: Math.max(4, Math.min(18, syncedCamera.zoom)),
      bearing: syncedCamera.bearing,
    });
    setTimeout(() => {
      syncingFromOutsideRef.current = false;
    }, 60);
  }, [syncedCamera]);

  return (
    <div className="relative w-full h-full">
      {webglError ? (
        <div className="w-full h-full relative">
          <img
            src="/media/madurai-satellite-esri.jpg"
            alt="Madurai basin satellite view"
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-[#1E2F2A]/45" />
        </div>
      ) : (
        <div
          ref={containerRef}
          className="w-full h-full bg-deep"
          aria-label="Interactive geospatial water body map"
        />
      )}

      {/* Bottom-Right Controls + PlainGIS Score Legend */}
      <div className="absolute right-4 bottom-24 lg:bottom-8 z-30 flex flex-col items-end gap-2">
        {legendOpen ? (
          <div className="hidden sm:flex items-center gap-3 glass-dark rounded-full px-3.5 py-1.5 text-[10px] font-mono">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rechargeLime" /> ≥70 High
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-cyanEnergy" /> 40–69
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber" /> &lt;40 / Survey
            </span>
            <button
              type="button"
              aria-label="Dismiss legend"
              onClick={() => setLegendOpen(false)}
              className="text-inkMuted hover:text-inkLight"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : null}

        {layersMenuOpen ? (
          <div className="glass-dark rounded-card p-3 w-48 space-y-2 text-xs font-mono">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Cluster Rings</span>
              <input
                type="checkbox"
                checked={showClusters}
                onChange={(e) => setShowClusters(e.target.checked)}
                className="accent-rechargeLime"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Hex Grid Overlay</span>
              <input
                type="checkbox"
                checked={hexGridEnabled}
                onChange={(e) => setHexGridEnabled(e.target.checked)}
                className="accent-rechargeLime"
              />
            </label>
            <div className="text-[10px] text-inkMuted pt-1 border-t border-white/10">
              Zoom: {zoomLevel}x
            </div>
          </div>
        ) : null}

        <div className="glass-dark rounded-full px-2 py-1 flex flex-row items-center gap-1">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => mapRef.current?.zoomIn()}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => mapRef.current?.zoomOut()}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Reset north"
            onClick={() => mapRef.current?.resetNorthPitch()}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
          >
            <Compass className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Toggle 3D pitch"
            onClick={() => setPitch3d((v) => !v)}
            className={`w-8 h-8 rounded-full font-mono text-[10px] font-bold flex items-center justify-center ${
              pitch3d ? "bg-rechargeLime text-darkText" : "hover:bg-white/10"
            }`}
          >
            3D
          </button>
          <button
            type="button"
            aria-label="Toggle Hex Grid"
            onClick={() => setHexGridEnabled((v) => !v)}
            className={`w-8 h-8 rounded-full flex items-center justify-center ${
              hexGridEnabled ? "bg-cyanEnergy text-darkText" : "hover:bg-white/10"
            }`}
          >
            <Hexagon className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Layer visibility"
            onClick={() => setLayersMenuOpen((v) => !v)}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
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
