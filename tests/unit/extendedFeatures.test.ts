import { describe, expect, it } from "vitest";
import { deriveDemCascadeLinks } from "@/lib/geo/cascade";
import { generateRestorationRecommendations } from "@/lib/hydro/recommender";

describe("DEM Cascade Linker", () => {
  it("links upstream high-elevation tank to nearby downstream tank with overflow estimate", () => {
    const edges = deriveDemCascadeLinks([
      {
        id: "up-1",
        name: "Upper Johad",
        type: "TANK",
        lat: 27.55,
        lng: 76.62,
        elevationM: 280,
        areaM2: 4000,
        rechargeM3Yr: 12000,
        communityDependency: 4,
      },
      {
        id: "down-1",
        name: "Lower Baoli",
        type: "BAOLI",
        lat: 27.56,
        lng: 76.63,
        elevationM: 262,
        areaM2: 1800,
        rechargeM3Yr: 7500,
        communityDependency: 5,
      },
    ]);

    expect(edges).toHaveLength(1);
    expect(edges[0]!.upstreamId).toBe("up-1");
    expect(edges[0]!.downstreamId).toBe("down-1");
    expect(edges[0]!.elevationDropM).toBe(18);
    expect(edges[0]!.estimatedOverflowCaptureM3Yr).toBeGreaterThan(0);
  });
});

describe("Explainable AI Restoration Recommender", () => {
  it("recommends targeted desilting, masonry repair, and boundary demarcation for degraded site", () => {
    const res = generateRestorationRecommendations({
      type: "BAOLI",
      areaM2: 2400,
      slopePct: 3.4,
      siltationPct: 48,
      encroachmentPct: 28,
      structuralCondition: 2,
      communityDependency: 5,
      soilHsg: "C",
      rainfallMmYr: 640,
    });

    const codes = res.interventions.map((i) => i.code);
    expect(codes).toContain("DESILTING");
    expect(codes).toContain("BUND_MASONRY");
    expect(codes).toContain("RECHARGE_TRENCHES");
    expect(codes).toContain("BOUNDARY_DEMARCATION");
  });
});
