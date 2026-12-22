export interface SpectralSample {
  greenDn: number;
  redDn: number;
  nirDn: number;
  swir16Dn: number | null;
}

export interface SpectralStats {
  ndviMean: number;
  ndwiMean: number;
  mndwiMean: number | null;
  waterFraction: number;
  waterSpreadM2: number;
  sampleCount: number;
}

export function computeSpectralIndices(
  samples: SpectralSample[],
  geometryAreaM2: number,
  scale = 0.0001
): SpectralStats | null {
  let validCount = 0;
  let ndviSum = 0;
  let ndwiSum = 0;
  let mndwiSum = 0;
  let mndwiCount = 0;
  let waterPixels = 0;

  for (const s of samples) {
    if (
      !Number.isFinite(s.greenDn) ||
      !Number.isFinite(s.redDn) ||
      !Number.isFinite(s.nirDn) ||
      s.greenDn <= 0 ||
      s.redDn <= 0 ||
      s.nirDn <= 0
    ) {
      continue;
    }

    const green = s.greenDn * scale;
    const red = s.redDn * scale;
    const nir = s.nirDn * scale;

    const ndviDenom = nir + red;
    const ndwiDenom = green + nir;
    if (ndviDenom <= 0 || ndwiDenom <= 0) continue;

    const ndvi = (nir - red) / ndviDenom;
    const ndwi = (green - nir) / ndwiDenom;

    let mndwi: number | null = null;
    if (s.swir16Dn !== null && Number.isFinite(s.swir16Dn) && s.swir16Dn > 0) {
      const swir = s.swir16Dn * scale;
      const mndwiDenom = green + swir;
      if (mndwiDenom > 0) {
        mndwi = (green - swir) / mndwiDenom;
        mndwiSum += mndwi;
        mndwiCount += 1;
      }
    }

    validCount += 1;
    ndviSum += ndvi;
    ndwiSum += ndwi;

    const isWater = mndwi !== null ? mndwi > 0 : ndwi > 0;
    if (isWater) waterPixels += 1;
  }

  if (validCount === 0) return null;

  const waterFraction = waterPixels / validCount;
  const effectiveArea = geometryAreaM2 > 0 ? geometryAreaM2 : validCount * 100;

  return {
    ndviMean: Math.round((ndviSum / validCount) * 10000) / 10000,
    ndwiMean: Math.round((ndwiSum / validCount) * 10000) / 10000,
    mndwiMean: mndwiCount > 0 ? Math.round((mndwiSum / mndwiCount) * 10000) / 10000 : null,
    waterFraction: Math.round(waterFraction * 10000) / 10000,
    waterSpreadM2: Math.round(waterFraction * effectiveArea * 100) / 100,
    sampleCount: validCount,
  };
}
