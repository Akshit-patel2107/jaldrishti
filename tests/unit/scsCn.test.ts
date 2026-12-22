import { describe, expect, it } from "vitest";
import { computeScsCnDailyRunoff, getCurveNumber, inferLandCoverFromOsmTags } from "@/lib/hydro/scsCn";

describe("SCS-CN runoff engine", () => {
  it("computes S, Ia, daily Q, and slope-adjusted runoff volume accurately", () => {
    const { cn, sourceNote } = getCurveNumber({
      hsg: "B",
      landCover: "CROPLAND",
      inferredFromTags: true,
    });
    expect(cn).toBe(78);

    // S = 25400/78 - 254 = 71.6410..., Ia = 14.3282...
    const res = computeScsCnDailyRunoff({
      cn,
      cnSourceNote: sourceNote,
      catchmentAreaM2: 100_000,
      slopePct: 10,
      dailyPrecipMm: [
        { date: "20240701", precipMm: 10 }, // <= Ia -> Q = 0
        { date: "20240702", precipMm: 60 }, // > Ia -> Q > 0
      ],
      validYears: 1,
    });

    const expectedS = 25400 / 78 - 254;
    const expectedIa = 0.2 * expectedS;
    const expectedQ = Math.pow(60 - expectedIa, 2) / (60 - expectedIa + expectedS);
    const expectedVol = 100_000 * (expectedQ / 1000) * 1.1;

    expect(res.retentionSMm).toBeCloseTo(expectedS, 1);
    expect(res.annualRunoffMm).toBeCloseTo(expectedQ, 1);
    expect(res.slopeFactor).toBe(1.1);
    expect(res.runoffM3Yr).toBeCloseTo(expectedVol, 0);
  });

  it("maps OSM landuse tags to TR-55 classes", () => {
    expect(inferLandCoverFromOsmTags({ landuse: "residential" })).toEqual({
      landCover: "URBAN_MIXED",
      inferredFromTags: true,
    });
    expect(inferLandCoverFromOsmTags({})).toEqual({
      landCover: "SCRUB_PASTURE",
      inferredFromTags: false,
    });
  });
});
