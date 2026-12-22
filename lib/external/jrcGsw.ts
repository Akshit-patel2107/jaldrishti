import * as turf from "@turf/turf";
import { fromUrl } from "geotiff";
import { z } from "zod";
import { fetchExternalJson, type ExternalResult } from "./http";

const planetaryStacSchema = z.object({
  features: z.array(
    z.object({
      id: z.string(),
      assets: z.object({
        occurrence: z.object({ href: z.string().url() }).optional(),
        seasonality: z.object({ href: z.string().url() }).optional(),
      }),
    })
  ),
});

export interface JrcGswMetrics {
  tileId: string;
  occurrencePct: number;
  seasonalityMonths: number;
  sampleCount: number;
  occurrenceHref: string;
}

async function sampleJrcCogMean(
  href: string,
  bbox: [number, number, number, number],
  maxValidValue: number
): Promise<{ mean: number; count: number } | null> {
  const tiff = await fromUrl(href);
  const img = await tiff.getImage();
  const [imgMinX, imgMinY, imgMaxX, imgMaxY] = img.getBoundingBox();
  const w = img.getWidth();
  const h = img.getHeight();
  if (
    imgMinX === undefined ||
    imgMinY === undefined ||
    imgMaxX === undefined ||
    imgMaxY === undefined
  ) {
    return null;
  }

  const resX = (imgMaxX - imgMinX) / w;
  const resY = (imgMaxY - imgMinY) / h;

  const [west, south, east, north] = bbox;
  const px0 = Math.max(0, Math.floor((west - imgMinX) / resX) - 1);
  const px1 = Math.min(w, Math.ceil((east - imgMinX) / resX) + 1);
  const py0 = Math.max(0, Math.floor((imgMaxY - north) / resY) - 1);
  const py1 = Math.min(h, Math.ceil((imgMaxY - south) / resY) + 1);
  if (px1 <= px0 || py1 <= py0) return null;

  const winW = Math.min(64, px1 - px0);
  const winH = Math.min(64, py1 - py0);
  const ras = await img.readRasters({ window: [px0, py0, px0 + winW, py0 + winH] });
  const arr = ras[0] as ArrayLike<number>;

  let sum = 0;
  let count = 0;
  for (let i = 0; i < arr.length; i++) {
    const val = arr[i];
    if (val !== undefined && Number.isFinite(val) && val >= 0 && val <= maxValidValue) {
      sum += val;
      count += 1;
    }
  }
  if (count === 0) return null;
  return { mean: sum / count, count };
}

export async function fetchJrcGswForSite(params: {
  lat: number;
  lng: number;
  areaM2: number;
}): Promise<ExternalResult<JrcGswMetrics>> {
  const { lat, lng, areaM2 } = params;
  const stacUrl =
    process.env.PLANETARY_STAC_URL ?? "https://planetarycomputer.microsoft.com/api/stac/v1/search";

  const radiusKm = Math.max(0.05, Math.min(1.5, Math.sqrt(Math.max(areaM2, 400) / Math.PI) / 1000));
  const buf = turf.buffer(turf.point([lng, lat]), radiusKm, { units: "kilometers" });
  const bbox = buf
    ? (turf.bbox(buf) as [number, number, number, number])
    : ([lng - 0.001, lat - 0.001, lng + 0.001, lat + 0.001] as [number, number, number, number]);

  const res = await fetchExternalJson({
    provider: "JRC_GSW",
    url: stacUrl,
    method: "POST",
    body: {
      collections: ["jrc-gsw"],
      bbox,
      limit: 2,
    },
    ttlMs: 30 * 24 * 60 * 60 * 1000,
    timeoutMs: 25_000,
    minIntervalMs: 350,
    schema: planetaryStacSchema,
  });

  if (!res.ok) return res;

  for (const feat of res.data.features) {
    const occHref = feat.assets.occurrence?.href;
    if (!occHref) continue;
    try {
      const occ = await sampleJrcCogMean(occHref, bbox, 100);
      if (!occ) continue;
      let seasonalityMonths = 0;
      if (feat.assets.seasonality?.href) {
        try {
          const seas = await sampleJrcCogMean(feat.assets.seasonality.href, bbox, 12);
          if (seas) seasonalityMonths = Math.round(seas.mean * 10) / 10;
        } catch {
          // optional asset
        }
      }
      return {
        ok: true,
        data: {
          tileId: feat.id,
          occurrencePct: Math.round(occ.mean * 10) / 10,
          seasonalityMonths,
          sampleCount: occ.count,
          occurrenceHref: occHref,
        },
        provenance: res.provenance,
      };
    } catch {
      // try next matching JRC tile
    }
  }

  return {
    ok: false,
    errorCode: "JRC_UNAVAILABLE",
    message: "No readable JRC Global Surface Water COG window at this coordinate",
    url: stacUrl,
  };
}
