import { WaterBodyType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { computeD8Catchment, computeHornSlopePct, decodeTerrariumRgb } from "@/lib/geo/d8";
import { classifyOsmWaterBodyType, dedupeWaterBodyCandidates } from "@/lib/geo/dedupe";
import { computeSpectralIndices } from "@/lib/geo/polygonSampling";

describe("Terrarium DEM decode, Horn slope, and D8 catchment", () => {
  it("decodes Terrarium RGB to exact meters", () => {
    // 32768 => elevation 0m: R=128, G=0, B=0
    expect(decodeTerrariumRgb(128, 0, 0)).toBe(0);
    // Elevation 256.5m => 33024.5 => R=129, G=0, B=128
    expect(decodeTerrariumRgb(129, 0, 128)).toBe(256.5);
  });

  it("computes positive Horn slope on inclined plane and D8 catchment draining to center", () => {
    const width = 5;
    const height = 5;
    const dem = new Float64Array(width * height);
    // Bowl sloping inward to (2,2)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        dem[y * width + x] = Math.hypot(x - 2, y - 2) * 10 + 100;
      }
    }
    const slopes = computeHornSlopePct(dem, width, height, 30);
    expect(slopes[1 * width + 1]!).toBeGreaterThan(0);

    const d8 = computeD8Catchment({
      dem,
      width,
      height,
      cellSizeM: 30,
      targetIndices: [2 * width + 2],
    });
    expect(d8.elevationM).toBe(100);
    expect(d8.contributingCells).toBe(25);
    expect(d8.catchmentAreaM2).toBe(25 * 900);
  });
});

describe("Sentinel-2 spectral math & OSM spatial dedupe", () => {
  it("computes NDVI, NDWI, MNDWI and water spread accurately", () => {
    const stats = computeSpectralIndices(
      [
        // Water pixel: high green (2000), low nir (500), low swir (300)
        { greenDn: 2000, redDn: 1000, nirDn: 500, swir16Dn: 300 },
        // Vegetation pixel: high nir (4000), low red (600)
        { greenDn: 1000, redDn: 600, nirDn: 4000, swir16Dn: 2000 },
        // Invalid nodata pixel (ignored)
        { greenDn: 0, redDn: 0, nirDn: 0, swir16Dn: 0 },
      ],
      10_000,
      0.0001
    );

    expect(stats).not.toBeNull();
    expect(stats!.sampleCount).toBe(2);
    expect(stats!.waterFraction).toBe(0.5);
    expect(stats!.waterSpreadM2).toBe(5000);
    expect(stats!.ndwiMean).toBeGreaterThan(-0.1);
  });

  it("deduplicates water bodies within 25m and prefers polygon over point", () => {
    expect(classifyOsmWaterBodyType({ historic: "stepwell", name: "Chand Baori" })).toBe(
      WaterBodyType.BAOLI
    );

    const { deduped, droppedCount } = dedupeWaterBodyCandidates(
      [
        {
          osmId: "node/1",
          sourceUrl: "https://osm.org/node/1",
          name: "Stepwell Point",
          localName: null,
          type: WaterBodyType.BAOLI,
          lat: 27.56,
          lng: 76.63,
          areaM2: 0,
          geoJson: { type: "Point", coordinates: [76.63, 27.56] },
          tags: { historic: "stepwell" },
        },
        {
          osmId: "way/2",
          sourceUrl: "https://osm.org/way/2",
          name: "Stepwell Poly",
          localName: null,
          type: WaterBodyType.BAOLI,
          lat: 27.56005,
          lng: 76.63005,
          areaM2: 1200,
          geoJson: {
            type: "Polygon",
            coordinates: [
              [
                [76.63, 27.56],
                [76.6304, 27.56],
                [76.6304, 27.5604],
                [76.63, 27.5604],
                [76.63, 27.56],
              ],
            ],
          },
          tags: { historic: "stepwell", name: "Stepwell Poly" },
        },
      ],
      25
    );
    expect(deduped).toHaveLength(1);
    expect(deduped[0]!.osmId).toBe("way/2");
    expect(droppedCount).toBe(1);
  });
});
