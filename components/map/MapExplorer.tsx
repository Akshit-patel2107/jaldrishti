"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";

export interface MapWaterBodyItem {
  id: string;
  name: string;
  type: string;
  status: string;
  districtName: string;
  state: string;
  lat: number;
  lng: number;
  areaM2: number;
  latestScore: {
    compositeScore: number;
    rechargeM3Yr: number;
    costInr: number;
    costPerM3Inr: number;
  } | null;
}

export function MapExplorer({
  items,
  selectedId,
  onSelect,
}: {
  items: MapWaterBodyItem[];
  selectedId: string | null;
  onSelect: (item: MapWaterBodyItem) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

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
        const center: [number, number] = first ? [first.lng, first.lat] : [76.63, 27.55];

        const map = new maplibregl.Map({
          container,
          center,
          zoom: first ? 10.5 : 4.5,
          style: {
            version: 8,
            sources: {
              osm: {
                type: "raster",
                tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
                tileSize: 256,
                attribution: "© OpenStreetMap contributors",
              },
            },
            layers: [
              {
                id: "osm-basemap",
                type: "raster",
                source: "osm",
                paint: {
                  "raster-saturation": -0.35,
                  "raster-brightness-max": 0.72,
                  "raster-contrast": 0.15,
                },
              },
            ],
          },
        });

        map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "top-right");

        map.on("error", (ev) => {
          if (ev?.error && String(ev.error).toLowerCase().includes("webgl")) {
            setWebglError("WebGL context unavailable in this browser; use the accessible site list below.");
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
            },
          }));

          map.addSource("waterbodies", {
            type: "geojson",
            data: { type: "FeatureCollection", features },
            cluster: true,
            clusterMaxZoom: 13,
            clusterRadius: 42,
          });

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

          map.addLayer({
            id: "unclustered-point",
            type: "circle",
            source: "waterbodies",
            filter: ["!", ["has", "point_count"]],
            paint: {
              "circle-color": [
                "case",
                [">=", ["get", "score"], 60],
                "#A3E635",
                [">=", ["get", "score"], 0],
                "#5EEAD4",
                "#F59E0B",
              ],
              "circle-radius": 7,
              "circle-stroke-width": 2,
              "circle-stroke-color": "#04151B",
            },
          });

          map.on("click", "unclustered-point", (e) => {
            const id = e.features?.[0]?.properties?.id as string | undefined;
            const found = items.find((i) => i.id === id);
            if (found) onSelect(found);
          });

          map.on("mouseenter", "unclustered-point", () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "unclustered-point", () => {
            map.getCanvas().style.cursor = "";
          });
        });

        ro = new ResizeObserver(() => {
          map.resize();
        });
        ro.observe(container);
        mapRef.current = map;
      } catch {
        setWebglError("WebGL MapLibre failed to initialize; use the accessible site directory below.");
      }
    })();

    return () => {
      cancelled = true;
      ro?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // Re-initialize cleanly when filtered site collection changes
  }, [items, onSelect]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const found = items.find((i) => i.id === selectedId);
    if (found) {
      map.flyTo({ center: [found.lng, found.lat], zoom: 13.5, essential: true });
    }
  }, [selectedId, items]);

  if (webglError) {
    return (
      <div className="h-[520px] rounded-panel glass-dark flex items-center justify-center p-6 text-center">
        <p className="font-mono text-xs text-amber max-w-md">{webglError}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-[520px] lg:h-[620px] rounded-panel overflow-hidden border border-white/15 bg-deep"
      aria-label="Interactive geospatial water body map"
    />
  );
}
