export function decodeTerrariumRgb(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

export function latLngToTileCoords(
  lat: number,
  lng: number,
  zoom: number
): { tileX: number; tileY: number; pixelX: number; pixelY: number } {
  const n = Math.pow(2, zoom);
  const xFloat = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const yFloat =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

  const tileX = Math.floor(xFloat);
  const tileY = Math.floor(yFloat);
  const pixelX = Math.min(255, Math.max(0, Math.floor((xFloat - tileX) * 256)));
  const pixelY = Math.min(255, Math.max(0, Math.floor((yFloat - tileY) * 256)));

  return { tileX, tileY, pixelX, pixelY };
}

export function computeWebMercatorPixelSizeM(lat: number, zoom: number): number {
  const earthCircumference = 40075016.686;
  return (earthCircumference * Math.cos((lat * Math.PI) / 180)) / (256 * Math.pow(2, zoom));
}

/**
 * Computes slope (%) using 3x3 Horn central difference method over a row-major DEM grid.
 */
export function computeHornSlopePct(
  dem: Float64Array,
  width: number,
  height: number,
  cellSizeM: number
): Float64Array {
  const slopes = new Float64Array(width * height);
  if (cellSizeM <= 0) return slopes;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const a = dem[(y - 1) * width + (x - 1)]!;
      const b = dem[(y - 1) * width + x]!;
      const c = dem[(y - 1) * width + (x + 1)]!;
      const d = dem[y * width + (x - 1)]!;
      const f = dem[y * width + (x + 1)]!;
      const g = dem[(y + 1) * width + (x - 1)]!;
      const h = dem[(y + 1) * width + x]!;
      const i = dem[(y + 1) * width + (x + 1)]!;

      const dzdx = (c + 2 * f + i - (a + 2 * d + g)) / (8 * cellSizeM);
      const dzdy = (g + 2 * h + i - (a + 2 * b + c)) / (8 * cellSizeM);
      slopes[y * width + x] = Math.sqrt(dzdx * dzdx + dzdy * dzdy) * 100;
    }
  }
  return slopes;
}

export interface D8CatchmentResult {
  elevationM: number;
  slopePct: number;
  catchmentAreaM2: number;
  contributingCells: number;
  methodNote: string;
}

// 8 neighbor offsets: E, SE, S, SW, W, NW, N, NE
const DX = [1, 1, 0, -1, -1, -1, 0, 1] as const;
const DY = [0, 1, 1, 1, 0, -1, -1, -1] as const;
const DIST_MULT = [1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2] as const;

export function computeD8Catchment(params: {
  dem: Float64Array;
  width: number;
  height: number;
  cellSizeM: number;
  targetIndices: number[];
  fallbackRadiusM?: number;
}): D8CatchmentResult {
  const { dem, width, height, cellSizeM, targetIndices, fallbackRadiusM = 500 } = params;
  const total = width * height;
  const receiver = new Int32Array(total).fill(-1);
  const targetSet = new Set(targetIndices);

  // 1. D8 steepest descent receiver
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const z0 = dem[idx]!;
      let bestSlope = 0;
      let bestIdx = -1;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d]!;
        const ny = y + DY[d]!;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        const drop = (z0 - dem[nIdx]!) / (cellSizeM * DIST_MULT[d]!);
        if (drop > bestSlope) {
          bestSlope = drop;
          bestIdx = nIdx;
        }
      }
      receiver[idx] = bestIdx;
    }
  }

  // 2. Trace which cells drain into targetSet (path compression with memoized state)
  // state: 0 = unvisited, 1 = visiting, 2 = drainsToTarget, 3 = drainsElsewhere
  const state = new Uint8Array(total);
  for (const idx of targetIndices) {
    if (idx >= 0 && idx < total) state[idx] = 2;
  }

  for (let i = 0; i < total; i++) {
    if (state[i] !== 0) continue;
    const path: number[] = [];
    let cur = i;
    let outcome = 3;
    while (cur !== -1) {
      if (state[cur] === 2) {
        outcome = 2;
        break;
      }
      if (state[cur] === 3 || state[cur] === 1) {
        outcome = 3;
        break;
      }
      state[cur] = 1;
      path.push(cur);
      cur = receiver[cur]!;
    }
    for (const node of path) {
      state[node] = outcome;
    }
  }

  let d8Count = 0;
  for (let i = 0; i < total; i++) {
    if (state[i] === 2) d8Count += 1;
  }

  const slopes = computeHornSlopePct(dem, width, height, cellSizeM);

  // Target median elevation & slope
  const targetElevs = targetIndices
    .map((i) => dem[i])
    .filter((v): v is number => v !== undefined && Number.isFinite(v))
    .sort((a, b) => a - b);
  const targetSlopes = targetIndices
    .map((i) => slopes[i])
    .filter((v): v is number => v !== undefined && Number.isFinite(v))
    .sort((a, b) => a - b);

  const medianElev = targetElevs[Math.floor(targetElevs.length / 2)] ?? dem[Math.floor(total / 2)] ?? 0;
  const medianSlope = targetSlopes[Math.floor(targetSlopes.length / 2)] ?? 0;

  const cellAreaM2 = cellSizeM * cellSizeM;
  let contributingCells = d8Count;
  let methodNote = "D8 steepest-descent upstream flow accumulation over AWS Terrarium DEM";

  // 3. Depression/stepwell fallback within 500m upslope radius if D8 yields only target cells
  if (d8Count <= Math.max(targetSet.size, 2) && targetIndices.length > 0) {
    const centerIdx = targetIndices[0]!;
    const cx = centerIdx % width;
    const cy = Math.floor(centerIdx / width);
    const radiusCells = Math.ceil(fallbackRadiusM / cellSizeM);
    let upslopeCount = targetSet.size;

    for (let y = Math.max(0, cy - radiusCells); y <= Math.min(height - 1, cy + radiusCells); y++) {
      for (let x = Math.max(0, cx - radiusCells); x <= Math.min(width - 1, cx + radiusCells); x++) {
        const idx = y * width + x;
        if (targetSet.has(idx)) continue;
        const distM = Math.hypot((x - cx) * cellSizeM, (y - cy) * cellSizeM);
        if (distM > fallbackRadiusM) continue;
        const z = dem[idx]!;
        if (z < medianElev) continue;
        const rec = receiver[idx]!;
        if (rec !== -1) {
          const rx = rec % width;
          const ry = Math.floor(rec / width);
          const recDistM = Math.hypot((rx - cx) * cellSizeM, (ry - cy) * cellSizeM);
          if (recDistM <= distM) {
            upslopeCount += 1;
          }
        }
      }
    }

    contributingCells = Math.max(contributingCells, upslopeCount);
    methodNote = `D8 depression fallback: upslope cells within ${fallbackRadiusM}m draining toward site`;
  }

  return {
    elevationM: Math.round(medianElev * 10) / 10,
    slopePct: Math.round(medianSlope * 100) / 100,
    catchmentAreaM2: Math.round(contributingCells * cellAreaM2),
    contributingCells,
    methodNote,
  };
}
