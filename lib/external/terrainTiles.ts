import { PNG } from "pngjs";
import { computeD8Catchment, computeWebMercatorPixelSizeM, decodeTerrariumRgb, latLngToTileCoords, type D8CatchmentResult } from "../geo/d8";
import { fetchExternalBuffer, type ExternalResult } from "./http";

export interface TerrainAnalysisData extends D8CatchmentResult {
  zoom: number;
  cellSizeM: number;
  tilesFetched: number;
  tileTemplateUrl: string;
}

export async function analyzeTerrainFromTerrarium(params: {
  lat: number;
  lng: number;
  areaM2: number;
}): Promise<ExternalResult<TerrainAnalysisData>> {
  const { lat, lng, areaM2 } = params;
  const zoom = areaM2 > 2_000_000 ? 12 : 13;
  const template =
    process.env.TERRAIN_TILES_TEMPLATE ??
    "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

  const center = latLngToTileCoords(lat, lng, zoom);
  const gridRadius = 1; // 3x3 tiles = 768x768 px (~3km x 3km at z=13)
  const tileSide = 256;
  const fullWidth = (gridRadius * 2 + 1) * tileSide;
  const fullHeight = fullWidth;

  const fullDem = new Float64Array(fullWidth * fullHeight);
  let tilesFetched = 0;

  const tasks: Array<Promise<{ dx: number; dy: number; png: PNG } | null>> = [];
  for (let dy = -gridRadius; dy <= gridRadius; dy++) {
    for (let dx = -gridRadius; dx <= gridRadius; dx++) {
      const tx = center.tileX + dx;
      const ty = center.tileY + dy;
      const tileUrl = template
        .replace("{z}", String(zoom))
        .replace("{x}", String(tx))
        .replace("{y}", String(ty));

      tasks.push(
        fetchExternalBuffer({
          provider: "TERRARIUM",
          url: tileUrl,
          timeoutMs: 25_000,
          minIntervalMs: 50,
        }).then((res) => {
          if (!res.ok) return null;
          const png = PNG.sync.read(res.buffer);
          return { dx, dy, png };
        })
      );
    }
  }

  const results = await Promise.all(tasks);
  for (const tile of results) {
    if (!tile) continue;
    tilesFetched += 1;
    const offsetX = (tile.dx + gridRadius) * tileSide;
    const offsetY = (tile.dy + gridRadius) * tileSide;
    for (let py = 0; py < tileSide; py++) {
      for (let px = 0; px < tileSide; px++) {
        const srcIdx = (py * tileSide + px) * 4;
        const r = tile.png.data[srcIdx] ?? 0;
        const g = tile.png.data[srcIdx + 1] ?? 0;
        const b = tile.png.data[srcIdx + 2] ?? 0;
        fullDem[(offsetY + py) * fullWidth + (offsetX + px)] = decodeTerrariumRgb(r, g, b);
      }
    }
  }

  if (tilesFetched === 0) {
    return {
      ok: false,
      errorCode: "TERRAIN_TILES_UNAVAILABLE",
      message: "Could not download AWS Terrarium DEM tiles",
      url: template,
    };
  }

  // Downsample 4x (768x768 -> 192x192) for fast deterministic D8 (~55m cell at z=13)
  const stride = 4;
  const width = fullWidth / stride;
  const height = fullHeight / stride;
  const dem = new Float64Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      dem[y * width + x] = fullDem[y * stride * fullWidth + x * stride] ?? 0;
    }
  }

  const centerFullX = gridRadius * tileSide + center.pixelX;
  const centerFullY = gridRadius * tileSide + center.pixelY;
  const cx = Math.min(width - 1, Math.max(0, Math.floor(centerFullX / stride)));
  const cy = Math.min(height - 1, Math.max(0, Math.floor(centerFullY / stride)));

  const cellSizeM = computeWebMercatorPixelSizeM(lat, zoom) * stride;
  const footprintRadiusCells = Math.max(
    1,
    Math.min(4, Math.round(Math.sqrt(Math.max(areaM2, 400) / Math.PI) / cellSizeM))
  );

  const targetIndices: number[] = [];
  for (let y = Math.max(0, cy - footprintRadiusCells); y <= Math.min(height - 1, cy + footprintRadiusCells); y++) {
    for (let x = Math.max(0, cx - footprintRadiusCells); x <= Math.min(width - 1, cx + footprintRadiusCells); x++) {
      targetIndices.push(y * width + x);
    }
  }

  const d8 = computeD8Catchment({
    dem,
    width,
    height,
    cellSizeM,
    targetIndices,
    fallbackRadiusM: 500,
  });

  return {
    ok: true,
    data: {
      ...d8,
      zoom,
      cellSizeM: Math.round(cellSizeM * 10) / 10,
      tilesFetched,
      tileTemplateUrl: template,
    },
    provenance: {
      provider: "AWS_TERRARIUM",
      url: template
        .replace("{z}", String(zoom))
        .replace("{x}", String(center.tileX))
        .replace("{y}", String(center.tileY)),
      fetchedAt: new Date().toISOString(),
      cached: false,
      stale: false,
      note: d8.methodNote,
    },
  };
}
