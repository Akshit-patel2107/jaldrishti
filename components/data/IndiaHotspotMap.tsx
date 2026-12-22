"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatNumber } from "@/lib/utils";

export interface DistrictHotspot {
  id: string;
  name: string;
  state: string;
  slug: string;
  lat: number;
  lng: number;
  waterBodyCount: number;
  scoredCount: number;
  rechargeM3Yr: number;
  avgCompositeScore: number | null;
  boundaryGeoJson?: unknown;
}

export function IndiaHotspotMap({ hotspots }: { hotspots: DistrictHotspot[] }) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<DistrictHotspot | null>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let mapInstance: import("maplibre-gl").Map | null = null;
    let ro: ResizeObserver | null = null;

    void (async () => {
      try {
        const maplibregl = (await import("maplibre-gl")).default;
        if (cancelled) return;

        const map = new maplibregl.Map({
          container,
          center: [78.6, 23.2],
          zoom: 3.65,
          attributionControl: false,
          interactive: true,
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
              hillshade: {
                type: "raster",
                tiles: ["https://tile.opentopomap.org/{z}/{x}/{y}.png"],
                tileSize: 256,
                maxzoom: 17,
              },
            },
            layers: [
              {
                id: "esri-sat",
                type: "raster",
                source: "esri",
                paint: {
                  "raster-brightness-max": 0.62,
                  "raster-contrast": 0.2,
                  "raster-saturation": -0.15,
                },
              },
              {
                id: "topo-relief",
                type: "raster",
                source: "hillshade",
                paint: {
                  "raster-opacity": 0.25,
                },
              },
            ],
          },
        });

        map.on("error", (ev) => {
          if (ev?.error && String(ev.error).toLowerCase().includes("webgl")) {
            setWebglError(true);
          }
        });

        map.on("load", () => {
          if (cancelled) return;

          const boundaryFeatures = hotspots
            .filter((d) => Boolean(d.boundaryGeoJson))
            .map((d) => ({
              type: "Feature" as const,
              geometry: d.boundaryGeoJson as GeoJSON.Geometry,
              properties: { id: d.id, name: d.name },
            }));

          if (boundaryFeatures.length > 0) {
            map.addSource("district-boundaries", {
              type: "geojson",
              data: { type: "FeatureCollection", features: boundaryFeatures },
            });
            map.addLayer({
              id: "district-fill",
              type: "fill",
              source: "district-boundaries",
              paint: {
                "fill-color": "#38BDF8",
                "fill-opacity": 0.16,
              },
            });
            map.addLayer({
              id: "district-outline",
              type: "line",
              source: "district-boundaries",
              paint: {
                "line-color": "#5EEAD4",
                "line-width": 1.5,
              },
            });
          }

          const pointFeatures = hotspots.map((d) => ({
            type: "Feature" as const,
            geometry: {
              type: "Point" as const,
              coordinates: [d.lng, d.lat],
            },
            properties: {
              id: d.id,
              name: d.name,
              state: d.state,
              count: d.waterBodyCount,
              score: d.avgCompositeScore ?? -1,
            },
          }));

          map.addSource("hotspots", {
            type: "geojson",
            data: { type: "FeatureCollection", features: pointFeatures },
          });

          map.addLayer({
            id: "hotspot-glow",
            type: "circle",
            source: "hotspots",
            paint: {
              "circle-color": [
                "case",
                [">=", ["get", "score"], 70],
                "#A3E635",
                [">=", ["get", "score"], 40],
                "#38BDF8",
                "#F59E0B",
              ],
              "circle-radius": 15,
              "circle-opacity": 0.28,
            },
          });

          map.addLayer({
            id: "hotspot-core",
            type: "circle",
            source: "hotspots",
            paint: {
              "circle-color": [
                "case",
                [">=", ["get", "score"], 70],
                "#A3E635",
                [">=", ["get", "score"], 40],
                "#38BDF8",
                "#F59E0B",
              ],
              "circle-radius": 6.5,
              "circle-stroke-width": 2,
              "circle-stroke-color": "#04151B",
            },
          });

          map.on("click", "hotspot-core", (e) => {
            const id = e.features?.[0]?.properties?.id as string | undefined;
            if (id) router.push(`/map?districtId=${encodeURIComponent(id)}`);
          });

          map.on("mouseenter", "hotspot-core", (e) => {
            map.getCanvas().style.cursor = "pointer";
            const id = e.features?.[0]?.properties?.id as string | undefined;
            const found = hotspots.find((h) => h.id === id) ?? null;
            setHovered(found);
          });

          map.on("mouseleave", "hotspot-core", () => {
            map.getCanvas().style.cursor = "";
            setHovered(null);
          });
        });

        ro = new ResizeObserver(() => map.resize());
        ro.observe(container);
        mapInstance = map;
      } catch {
        setWebglError(true);
      }
    })();

    return () => {
      cancelled = true;
      ro?.disconnect();
      mapInstance?.remove();
    };
  }, [hotspots, router]);

  return (
    <div className="relative w-full space-y-3">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="font-mono text-xs uppercase tracking-widest text-aqua truncate">
          Satellite Relief Hotspots ({hotspots.length})
        </span>
        {hovered ? (
          <span className="font-mono text-xs text-rechargeLime tabular-metrics truncate">
            {hovered.name}, {hovered.state}: {hovered.waterBodyCount} sites
          </span>
        ) : (
          <span className="font-mono text-[11px] text-inkMuted truncate">
            ESRI Imagery + PostGIS
          </span>
        )}
      </div>

      <div className="relative rounded-control overflow-hidden border border-white/15 bg-deep h-[310px]">
        {webglError ? (
          <div className="relative w-full h-full">
            <img
              src="/media/satellite-terrain.jpg"
              alt="India watershed satellite relief"
              className="w-full h-full object-cover opacity-75"
            />
            <div className="absolute inset-0 bg-abyss/55 flex items-end p-4">
              <p className="font-mono text-xs text-inkLight">
                Interactive satellite relief requires WebGL; select a district node below.
              </p>
            </div>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="w-full h-full"
            aria-label="India satellite relief hotspot map"
          />
        )}
      </div>

      {hotspots.length === 0 ? (
        <p className="text-center font-mono text-xs text-inkMuted">
          No district cohorts ingested yet.{" "}
          <Link href="/detection" className="text-cyanEnergy underline">
            Scan a district in /detection
          </Link>
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {hotspots.slice(0, 4).map((d) => (
            <Link
              key={d.id}
              href={`/map?districtId=${encodeURIComponent(d.id)}`}
              className="min-w-0 flex items-center justify-between gap-2 rounded-control bg-abyss/70 border border-white/10 px-3 py-2 text-xs hover:border-cyanEnergy transition-colors"
            >
              <span className="font-medium text-inkLight truncate">
                {d.name}, {d.state}
              </span>
              <span className="font-mono text-aqua tabular-metrics shrink-0">
                {formatNumber(d.waterBodyCount)} sites
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
