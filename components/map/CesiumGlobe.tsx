"use client";

import { useEffect, useRef, useState } from "react";
import type { BasemapMode, MapWaterBodyItem } from "./MapExplorer";

export type GlobeViewMode = "SATELLITE" | "TERRAIN" | "INTELLIGENCE";

export interface MapRuntimeConfig {
  hasGoogleMapsKey: boolean;
  googleMapsApiKey: string | null;
  hasCesiumIonToken: boolean;
  cesiumIonToken: string | null;
  hasGeeCredentials: boolean;
  fallbackMode: boolean;
  pilotCenter: {
    district: string;
    state: string;
    lat: number;
    lng: number;
  };
}

export interface HydroOverlayData {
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
}

export interface LayerVisibilityFlags {
  boundaries?: boolean;
  catchment: boolean;
  cascades: boolean;
  encroachment: boolean;
  complaints: boolean;
}

let cesiumScriptPromise: Promise<typeof import("cesium")> | null = null;

function loadCesiumGlobal(): Promise<typeof import("cesium")> {
  const win = window as unknown as {
    Cesium?: typeof import("cesium");
    CESIUM_BASE_URL?: string;
  };
  win.CESIUM_BASE_URL = "/cesium";
  if (win.Cesium) return Promise.resolve(win.Cesium);
  if (cesiumScriptPromise) return cesiumScriptPromise;

  cesiumScriptPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById("cesium-runtime-js") as HTMLScriptElement | null;
    if (existing && win.Cesium) {
      resolve(win.Cesium);
      return;
    }
    const script = document.createElement("script");
    script.id = "cesium-runtime-js";
    script.src = "/cesium/Cesium.js";
    script.async = true;
    script.onload = () => {
      if (win.Cesium) resolve(win.Cesium);
      else reject(new Error("Cesium global failed to attach"));
    };
    script.onerror = () => reject(new Error("Failed to load /cesium/Cesium.js"));
    document.head.appendChild(script);
  });

  return cesiumScriptPromise;
}

function ensureCesiumStylesheet() {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("cesium-widgets-css");
  if (!existing) {
    const link = document.createElement("link");
    link.id = "cesium-widgets-css";
    link.rel = "stylesheet";
    link.href = "/cesium/Widgets/widgets.css";
    document.head.appendChild(link);
  }
}

export function CesiumGlobe({
  items,
  selectedId,
  viewMode,
  verticalExaggeration,
  mapConfig,
  hydroData,
  layerFlags,
  flyTarget,
  onSelect,
}: {
  items: MapWaterBodyItem[];
  selectedId: string | null;
  viewMode: GlobeViewMode;
  verticalExaggeration: number;
  mapConfig: MapRuntimeConfig | null;
  hydroData: HydroOverlayData | null;
  layerFlags: LayerVisibilityFlags;
  flyTarget: { lat: number; lng: number; altitudeM?: number } | null;
  onSelect: (item: MapWaterBodyItem) => void;
  basemap?: BasemapMode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<import("cesium").Viewer | null>(null);
  const cesiumRef = useRef<typeof import("cesium") | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const [webglError, setWebglError] = useState<string | null>(null);
  const [tilesetBadge, setTilesetBadge] = useState<string>("Initializing 3D Globe...");

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let destroyed = false;
    ensureCesiumStylesheet();

    void (async () => {
      try {
        const Cesium = await loadCesiumGlobal();
        if (destroyed || !container) return;
        cesiumRef.current = Cesium;

        if (mapConfig?.hasCesiumIonToken && mapConfig.cesiumIonToken) {
          Cesium.Ion.defaultAccessToken = mapConfig.cesiumIonToken;
        }

        const imageryUrl =
          viewMode === "TERRAIN"
            ? "https://tile.opentopomap.org/{z}/{x}/{y}.png"
            : viewMode === "INTELLIGENCE"
              ? "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"
              : "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

        const imageryProvider = new Cesium.UrlTemplateImageryProvider({
          url: imageryUrl,
          maximumLevel: 18,
          credit:
            viewMode === "TERRAIN"
              ? "© OpenTopoMap (CC-BY-SA)"
              : viewMode === "INTELLIGENCE"
                ? "© CARTO / OpenStreetMap"
                : "© Esri World Imagery",
        });

        let terrainProvider: import("cesium").TerrainProvider = new Cesium.EllipsoidTerrainProvider();
        if (viewMode === "TERRAIN" && mapConfig?.hasCesiumIonToken && mapConfig.cesiumIonToken) {
          try {
            terrainProvider = await Cesium.createWorldTerrainAsync({
              requestWaterMask: true,
              requestVertexNormals: true,
            });
          } catch {
            terrainProvider = new Cesium.EllipsoidTerrainProvider();
          }
        }

        if (destroyed) return;

        const viewer = new Cesium.Viewer(container, {
          baseLayer: new Cesium.ImageryLayer(imageryProvider),
          baseLayerPicker: false,
          geocoder: false,
          homeButton: false,
          sceneModePicker: false,
          navigationHelpButton: false,
          animation: false,
          timeline: false,
          fullscreenButton: false,
          selectionIndicator: false,
          infoBox: false,
          terrainProvider,
          requestRenderMode: false,
        });

        viewer.scene.globe.depthTestAgainstTerrain = viewMode === "TERRAIN";
        viewer.scene.globe.enableLighting = viewMode === "TERRAIN";
        viewer.scene.verticalExaggeration =
          viewMode === "TERRAIN" ? verticalExaggeration : 1.0;

        if (viewMode === "TERRAIN" && Cesium.Material?.fromType) {
          try {
            viewer.scene.globe.material = Cesium.Material.fromType("SlopeRamp", {});
          } catch {
            // Optional slope ramp material on supported terrain builds
          }
        } else {
          viewer.scene.globe.material = undefined;
        }

        // Enforce Google Maps Platform Photorealistic 3D Tiles when GOOGLE_MAPS_API_KEY is configured
        if (
          (viewMode === "SATELLITE" || viewMode === "TERRAIN") &&
          mapConfig?.hasGoogleMapsKey &&
          mapConfig.googleMapsApiKey
        ) {
          try {
            const googleTileset = await Cesium.createGooglePhotorealistic3DTileset({
              key: mapConfig.googleMapsApiKey,
              onlyUsingWithGoogleGeocoder: true,
            });
            if (!destroyed) {
              viewer.scene.primitives.add(googleTileset);
              viewer.scene.globe.show = false;
              setTilesetBadge("GOOGLE PHOTOREALISTIC 3D TILES ACTIVE");
            }
          } catch {
            setTilesetBadge("OPEN ESRI / OSM 3D FALLBACK ACTIVE");
          }
        } else {
          setTilesetBadge(
            viewMode === "TERRAIN"
              ? `3D TERRAIN (${verticalExaggeration.toFixed(1)}x) • OPEN FALLBACK`
              : viewMode === "INTELLIGENCE"
                ? "INTELLIGENCE 3D OVERLAY"
                : "OPEN SATELLITE 3D FALLBACK"
          );
        }

        // Initial camera centered on Madurai pilot district (9.9252 N, 78.1198 E) looking down across the basin
        const targetLat = flyTarget?.lat ?? 9.9252;
        const targetLng = flyTarget?.lng ?? 78.1198;
        const targetAlt = flyTarget?.altitudeM ?? 13500;
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(targetLng, targetLat - 0.018, targetAlt),
          orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-72),
            roll: 0,
          },
        });

        const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        handler.setInputAction((movement: { position: import("cesium").Cartesian2 }) => {
          const picked = viewer.scene.pick(movement.position);
          if (Cesium.defined(picked) && picked.id?.properties?.waterBodyId) {
            const wbId = picked.id.properties.waterBodyId.getValue() as string;
            const found = itemsRef.current.find((i) => i.id === wbId);
            if (found) onSelectRef.current(found);
          }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

        viewerRef.current = viewer;
      } catch (err) {
        console.warn("[CesiumGlobe] WebGL initialization fallback:", err);
        setWebglError("3D WebGL context unavailable on this GPU; switch to 2D MapLibre pane.");
      }
    })();

    return () => {
      destroyed = true;
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.destroy();
      }
      viewerRef.current = null;
    };
    // Rebuild viewer only when base viewMode or token availability changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, mapConfig?.hasGoogleMapsKey, mapConfig?.hasCesiumIonToken]);

  // Update vertical exaggeration smoothly without destroying viewer
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    viewer.scene.verticalExaggeration =
      viewMode === "TERRAIN" ? verticalExaggeration : 1.0;
  }, [verticalExaggeration, viewMode]);

  // Sync water bodies, D8 catchment/cascades, encroachment buffers, and complaints
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || viewer.isDestroyed()) return;

    viewer.entities.removeAll();

    // 1. Water bodies (actual OSM polygon footprints + markers/columns)
    for (const site of items) {
      const score = site.latestScore?.compositeScore ?? 25;
      const isSelected = site.id === selectedId;
      const hexColor =
        score >= 70 ? "#A3E635" : score >= 40 ? "#38BDF8" : "#F59E0B";
      const cesiumColor = Cesium.Color.fromCssColorString(hexColor);

      if (layerFlags.boundaries !== false && site.geometryGeoJson?.type === "Polygon") {
        const ring = site.geometryGeoJson.coordinates[0];
        if (ring && ring.length >= 3) {
          const flatPoly: number[] = [];
          for (const pt of ring) {
            if (pt[0] !== undefined && pt[1] !== undefined) flatPoly.push(pt[0], pt[1]);
          }
          if (flatPoly.length >= 6) {
            viewer.entities.add({
              name: site.name,
              properties: { waterBodyId: site.id },
              polygon: {
                hierarchy: Cesium.Cartesian3.fromDegreesArray(flatPoly),
                material: cesiumColor.withAlpha(isSelected ? 0.58 : 0.34),
                outline: true,
                outlineColor: isSelected ? Cesium.Color.WHITE : cesiumColor,
                extrudedHeight:
                  viewMode === "INTELLIGENCE"
                    ? Math.max(30, score * 4)
                    : viewMode === "TERRAIN"
                      ? 18 * verticalExaggeration
                      : 6,
              },
            });
          }
        }
      }

      const heightM =
        viewMode === "INTELLIGENCE"
          ? Math.max(80, score * 12)
          : viewMode === "TERRAIN"
            ? Math.max(50, (site.elevationM ?? 140) * 0.35 * verticalExaggeration)
            : 25;

      viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(site.lng, site.lat, heightM * 0.5),
        name: site.name,
        properties: { waterBodyId: site.id },
        point: {
          pixelSize: isSelected ? 14 : 9,
          color: cesiumColor,
          outlineColor: Cesium.Color.fromCssColorString("#04151B"),
          outlineWidth: 2,
        },
        ...(viewMode !== "SATELLITE"
          ? {
              cylinder: {
                length: heightM,
                topRadius: isSelected ? 95 : 55,
                bottomRadius: isSelected ? 110 : 65,
                material: cesiumColor.withAlpha(isSelected ? 0.85 : 0.45),
                outline: true,
                outlineColor: cesiumColor,
              },
            }
          : {}),
        label: isSelected
          ? {
              text: `${site.name}\n${site.latestScore ? `Score ${score.toFixed(0)} • ${Math.round(site.latestScore.rechargeM3Yr)} m3/yr` : site.type}`,
              font: "12px monospace",
              fillColor: Cesium.Color.WHITE,
              backgroundColor: Cesium.Color.fromCssColorString("#04151B").withAlpha(0.82),
              showBackground: true,
              verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
              pixelOffset: new Cesium.Cartesian2(0, -18),
            }
          : undefined,
      });
    }

    // 2. D8 Catchment rings
    if (layerFlags.catchment && hydroData?.catchmentGeoJson?.features) {
      for (const feat of hydroData.catchmentGeoJson.features) {
        if (feat.geometry.type !== "Polygon") continue;
        const coords = feat.geometry.coordinates[0];
        if (!coords || coords.length < 3) continue;
        const flat: number[] = [];
        for (const c of coords) {
          flat.push(c[0]!, c[1]!);
        }
        viewer.entities.add({
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
            material: Cesium.Color.fromCssColorString("#38BDF8").withAlpha(0.16),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString("#5EEAD4").withAlpha(0.7),
          },
        });
      }
    }

    // 3. Upstream -> Downstream Cascade Links (Terrain + Intelligence)
    if (layerFlags.cascades && hydroData?.drainageGeoJson?.features) {
      for (const feat of hydroData.drainageGeoJson.features) {
        if (feat.geometry.type !== "LineString") continue;
        const pts = feat.geometry.coordinates;
        if (pts.length < 2) continue;
        const flat: number[] = [];
        for (const p of pts) {
          flat.push(p[0]!, p[1]!, 80 * verticalExaggeration);
        }
        viewer.entities.add({
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat),
            width: 5,
            material: new Cesium.PolylineArrowMaterialProperty(
              Cesium.Color.fromCssColorString("#A3E635")
            ),
          },
        });
      }
    }

    // 4. Encroachment Buffers
    if (layerFlags.encroachment && hydroData?.encroachmentGeoJson?.features) {
      for (const feat of hydroData.encroachmentGeoJson.features) {
        if (feat.geometry.type !== "Polygon") continue;
        const coords = feat.geometry.coordinates[0];
        if (!coords || coords.length < 3) continue;
        const flat: number[] = [];
        for (const c of coords) {
          flat.push(c[0]!, c[1]!);
        }
        viewer.entities.add({
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
            material: Cesium.Color.fromCssColorString("#F59E0B").withAlpha(0.24),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString("#EF4444"),
          },
        });
      }
    }

    // 5. Community Complaints
    if (layerFlags.complaints && hydroData?.complaints) {
      for (const cmp of hydroData.complaints) {
        viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(cmp.lng, cmp.lat, 90),
          point: {
            pixelSize: 10,
            color: Cesium.Color.fromCssColorString("#EF4444"),
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 2,
          },
        });
      }
    }
  }, [items, selectedId, viewMode, verticalExaggeration, hydroData, layerFlags]);

  // Smooth camera flyTo when 2D feature clicked or district switched
  useEffect(() => {
    const viewer = viewerRef.current;
    const Cesium = cesiumRef.current;
    if (!viewer || !Cesium || viewer.isDestroyed() || !flyTarget) return;

    const alt = flyTarget.altitudeM ?? 2400;
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        flyTarget.lng,
        flyTarget.lat - (alt > 8000 ? 0.018 : 0.005),
        alt
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-68),
        roll: 0,
      },
      duration: 1.0,
    });
  }, [flyTarget]);

  if (webglError) {
    return (
      <div className="w-full h-full relative bg-deep flex items-center justify-center p-6 text-center">
        <img
          src="/media/satellite-terrain.jpg"
          alt="Watershed 3D terrain fallback"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="relative z-10 glass-dark rounded-panel p-6 max-w-md space-y-2">
          <p className="font-mono text-xs uppercase text-amber">3D WebGL Unavailable</p>
          <p className="text-xs text-inkMuted">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-abyss">
      <div ref={containerRef} className="w-full h-full" aria-label="Cesium 3D Geospatial Globe" />
      <div className="pointer-events-none absolute top-[128px] right-3 z-20 hidden sm:flex items-center gap-2 rounded-full bg-abyss/80 border border-white/15 px-3 py-1 font-mono text-[10px] text-aqua whitespace-nowrap">
        <span className="w-2 h-2 rounded-full bg-rechargeLime animate-pulse" />
        <span>{tilesetBadge}</span>
      </div>
    </div>
  );
}
