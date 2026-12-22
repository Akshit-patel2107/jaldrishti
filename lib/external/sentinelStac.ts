import * as turf from "@turf/turf";
import { fromUrl } from "geotiff";
import proj4 from "proj4";
import { z } from "zod";
import { computeSpectralIndices, type SpectralSample } from "../geo/polygonSampling";
import { fetchExternalJson, type ExternalResult } from "./http";

const stacFeatureSchema = z.object({
  id: z.string(),
  properties: z.object({
    datetime: z.string(),
    "eo:cloud_cover": z.number().optional(),
    "proj:epsg": z.number().optional(),
  }),
  assets: z.object({
    green: z.object({ href: z.string().url() }),
    red: z.object({ href: z.string().url() }),
    nir: z.object({ href: z.string().url() }),
    swir16: z.object({ href: z.string().url() }).optional(),
  }),
});

const stacSearchResponseSchema = z.object({
  features: z.array(stacFeatureSchema),
});

export interface SentinelSceneObservation {
  sceneId: string;
  acquiredAt: Date;
  cloudCoverPct: number;
  ndwiMean: number;
  ndviMean: number;
  mndwiMean: number | null;
  waterSpreadM2: number;
  sampleCount: number;
  processingVersion: string;
  assetsJson: {
    green: string;
    red: string;
    nir: string;
    swir16: string | null;
  };
  stacSearchUrl: string;
}

function getUtmProjString(epsgCode: number): string | null {
  if (epsgCode >= 32601 && epsgCode <= 32660) {
    const zone = epsgCode - 32600;
    return `+proj=utm +zone=${zone} +datum=WGS84 +units=m +no_defs`;
  }
  if (epsgCode >= 32701 && epsgCode <= 32760) {
    const zone = epsgCode - 32700;
    return `+proj=utm +zone=${zone} +south +datum=WGS84 +units=m +no_defs`;
  }
  return null;
}

function buildPolygonMask(
  geometry: GeoJSON.Polygon | GeoJSON.Point,
  lat: number,
  lng: number
): GeoJSON.Feature<GeoJSON.Polygon> {
  if (geometry.type === "Polygon") {
    return turf.polygon(geometry.coordinates);
  }
  // Point structure (e.g. historic stepwell node): sample 25m buffer footprint
  const buffered = turf.buffer(turf.point([lng, lat]), 0.025, { units: "kilometers" });
  if (buffered && buffered.geometry.type === "Polygon") {
    return buffered as GeoJSON.Feature<GeoJSON.Polygon>;
  }
  return turf.bboxPolygon([lng - 0.00025, lat - 0.00025, lng + 0.00025, lat + 0.00025]);
}

async function sampleCogWindow(params: {
  feature: z.infer<typeof stacFeatureSchema>;
  maskPoly: GeoJSON.Feature<GeoJSON.Polygon>;
  areaM2: number;
}): Promise<Omit<SentinelSceneObservation, "stacSearchUrl"> | null> {
  const { feature, maskPoly, areaM2 } = params;

  const greenTiff = await fromUrl(feature.assets.green.href);
  const greenImg = await greenTiff.getImage();
  const geoKeys = greenImg.getGeoKeys() as { ProjectedCSTypeGeoKey?: number } | null;
  const epsg = feature.properties["proj:epsg"] ?? geoKeys?.ProjectedCSTypeGeoKey;
  if (!epsg) return null;
  const projStr = getUtmProjString(epsg);
  if (!projStr) return null;

  const [minLng, minLat, maxLng, maxLat] = turf.bbox(maskPoly);
  const [utmMinX, utmMinY] = proj4("EPSG:4326", projStr, [minLng, minLat]);
  const [utmMaxX, utmMaxY] = proj4("EPSG:4326", projStr, [maxLng, maxLat]);

  const bboxArr = greenImg.getBoundingBox();
  const imgMinX = bboxArr[0] ?? 0;
  const imgMinY = bboxArr[1] ?? 0;
  const imgMaxX = bboxArr[2] ?? 0;
  const imgMaxY = bboxArr[3] ?? 0;
  if (imgMaxX <= imgMinX || imgMaxY <= imgMinY) return null;
  const imgW = greenImg.getWidth();
  const imgH = greenImg.getHeight();

  const resX = (imgMaxX - imgMinX) / imgW;
  const resY = (imgMaxY - imgMinY) / imgH;

  const px0 = Math.max(0, Math.floor((utmMinX - imgMinX) / resX) - 1);
  const px1 = Math.min(imgW, Math.ceil((utmMaxX - imgMinX) / resX) + 1);
  const py0 = Math.max(0, Math.floor((imgMaxY - utmMaxY) / resY) - 1);
  const py1 = Math.min(imgH, Math.ceil((imgMaxY - utmMinY) / resY) + 1);

  if (px1 <= px0 || py1 <= py0) return null;

  // Cap window size to <= 120x120 to bound memory & transfer
  const winW = Math.min(120, px1 - px0);
  const winH = Math.min(120, py1 - py0);
  const windowBox: [number, number, number, number] = [px0, py0, px0 + winW, py0 + winH];

  const [redTiff, nirTiff] = await Promise.all([
    fromUrl(feature.assets.red.href),
    fromUrl(feature.assets.nir.href),
  ]);
  const [redImg, nirImg] = await Promise.all([redTiff.getImage(), nirTiff.getImage()]);

  const [greenRas, redRas, nirRas] = await Promise.all([
    greenImg.readRasters({ window: windowBox }),
    redImg.readRasters({ window: windowBox }),
    nirImg.readRasters({ window: windowBox }),
  ]);

  let swirArr: ArrayLike<number> | null = null;
  let swirW = 0;
  let swirH = 0;
  let swirPx0 = 0;
  let swirPy0 = 0;

  if (feature.assets.swir16) {
    try {
      const swirTiff = await fromUrl(feature.assets.swir16.href);
      const swirImg = await swirTiff.getImage();
      const sW = swirImg.getWidth();
      const sH = swirImg.getHeight();
      const sBbox = swirImg.getBoundingBox();
      const sMinX = sBbox[0] ?? 0;
      const sMinY = sBbox[1] ?? 0;
      const sMaxX = sBbox[2] ?? 0;
      const sMaxY = sBbox[3] ?? 0;
      if (sMaxX <= sMinX || sMaxY <= sMinY) throw new Error("Invalid SWIR bbox");
      const sResX = (sMaxX - sMinX) / sW;
      const sResY = (sMaxY - sMinY) / sH;
      swirPx0 = Math.max(0, Math.floor((utmMinX - sMinX) / sResX) - 1);
      const sPx1 = Math.min(sW, Math.ceil((utmMaxX - sMinX) / sResX) + 1);
      swirPy0 = Math.max(0, Math.floor((sMaxY - utmMaxY) / sResY) - 1);
      const sPy1 = Math.min(sH, Math.ceil((sMaxY - utmMinY) / sResY) + 1);
      if (sPx1 > swirPx0 && sPy1 > swirPy0) {
        swirW = Math.min(80, sPx1 - swirPx0);
        swirH = Math.min(80, sPy1 - swirPy0);
        const swirRas = await swirImg.readRasters({
          window: [swirPx0, swirPy0, swirPx0 + swirW, swirPy0 + swirH],
        });
        swirArr = swirRas[0] as ArrayLike<number>;
      }
    } catch {
      swirArr = null;
    }
  }

  const gData = greenRas[0] as ArrayLike<number>;
  const rData = redRas[0] as ArrayLike<number>;
  const nData = nirRas[0] as ArrayLike<number>;

  const totalPixels = winW * winH;
  const step = totalPixels > 2000 ? Math.ceil(Math.sqrt(totalPixels / 2000)) : 1;

  const samples: SpectralSample[] = [];
  for (let row = 0; row < winH; row += step) {
    for (let col = 0; col < winW; col += step) {
      const ux = imgMinX + (px0 + col + 0.5) * resX;
      const uy = imgMaxY - (py0 + row + 0.5) * resY;
      const [lonPt, latPt] = proj4(projStr, "EPSG:4326", [ux, uy]);
      if (
        lonPt !== undefined &&
        latPt !== undefined &&
        !turf.booleanPointInPolygon(turf.point([lonPt, latPt]), maskPoly)
      ) {
        continue;
      }

      const idx = row * winW + col;
      let swirVal: number | null = null;
      if (swirArr && swirW > 0 && swirH > 0) {
        const sr = Math.min(swirH - 1, Math.floor((row / winH) * swirH));
        const sc = Math.min(swirW - 1, Math.floor((col / winW) * swirW));
        swirVal = swirArr[sr * swirW + sc] ?? null;
      }

      samples.push({
        greenDn: gData[idx] ?? 0,
        redDn: rData[idx] ?? 0,
        nirDn: nData[idx] ?? 0,
        swir16Dn: swirVal,
      });
      if (samples.length >= 2000) break;
    }
    if (samples.length >= 2000) break;
  }

  const stats = computeSpectralIndices(samples, areaM2, 0.0001);
  if (!stats) return null;

  return {
    sceneId: feature.id,
    acquiredAt: new Date(feature.properties.datetime),
    cloudCoverPct: feature.properties["eo:cloud_cover"] ?? 0,
    ndwiMean: stats.ndwiMean,
    ndviMean: stats.ndviMean,
    mndwiMean: stats.mndwiMean,
    waterSpreadM2: stats.waterSpreadM2,
    sampleCount: stats.sampleCount,
    processingVersion: "S2_L2A_COG_V1",
    assetsJson: {
      green: feature.assets.green.href,
      red: feature.assets.red.href,
      nir: feature.assets.nir.href,
      swir16: feature.assets.swir16?.href ?? null,
    },
  };
}

export async function fetchSentinelObservationsForSite(params: {
  lat: number;
  lng: number;
  areaM2: number;
  geometry: GeoJSON.Polygon | GeoJSON.Point;
  dateFrom?: Date;
  dateTo?: Date;
  limit?: number;
}): Promise<ExternalResult<SentinelSceneObservation[]>> {
  const {
    lat,
    lng,
    areaM2,
    geometry,
    dateTo = new Date(),
    dateFrom = new Date(dateTo.getTime() - 365 * 24 * 60 * 60 * 1000),
    limit = 6,
  } = params;

  const stacUrl = process.env.SENTINEL_STAC_URL ?? "https://earth-search.aws.element84.com/v1/search";
  const maskPoly = buildPolygonMask(geometry, lat, lng);
  const bbox = turf.bbox(maskPoly);

  const searchBody = {
    collections: ["sentinel-2-l2a"],
    bbox,
    datetime: `${dateFrom.toISOString()}/${dateTo.toISOString()}`,
    query: {
      "eo:cloud_cover": { lt: 30 },
    },
    sortby: [{ field: "properties.datetime", direction: "desc" }],
    limit: 20,
  };

  const stacRes = await fetchExternalJson({
    provider: "SENTINEL_STAC",
    url: stacUrl,
    method: "POST",
    body: searchBody,
    ttlMs: 24 * 60 * 60 * 1000,
    timeoutMs: 30_000,
    minIntervalMs: 350,
    schema: stacSearchResponseSchema,
  });

  if (!stacRes.ok) return stacRes;

  const observations: SentinelSceneObservation[] = [];
  for (const feature of stacRes.data.features) {
    if (observations.length >= limit) break;
    try {
      const obs = await sampleCogWindow({ feature, maskPoly, areaM2 });
      if (obs) {
        observations.push({ ...obs, stacSearchUrl: stacUrl });
      }
    } catch {
      // Skip unreadable COG scene and try next low-cloud scene
    }
  }

  if (observations.length === 0) {
    return {
      ok: false,
      errorCode: "NO_VALID_SCENE",
      message: "No cloud-free Sentinel-2 L2A COG scenes with valid pixels found in date range",
      url: stacUrl,
    };
  }

  return {
    ok: true,
    data: observations,
    provenance: stacRes.provenance,
  };
}
