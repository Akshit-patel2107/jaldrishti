import { describe, expect, it } from "vitest";
import { aggregateNasaPowerDailySeries } from "@/lib/external/nasaPower";
import { parseSoilGridsPayload } from "@/lib/external/soilGrids";
import { classifyUsdaSoilTexture, deriveHsgFromTexture } from "@/lib/hydro/soil";

describe("NASA POWER rainfall aggregation", () => {
  it("filters fill values (-999) and computes mean across complete calendar years", () => {
    const series: Record<string, number> = {};
    for (let d = 1; d <= 365; d++) {
      const mm = String(Math.min(12, Math.floor((d - 1) / 30) + 1)).padStart(2, "0");
      const dd = String(((d - 1) % 28) + 1).padStart(2, "0");
      series[`2023${mm}${dd}`] = d <= 300 ? 2 : 0; // 600 mm total in 2023
      series[`2024${mm}${dd}`] = d <= 300 ? 3 : 0; // 900 mm total in 2024
    }
    // Use unique day keys across 300+ days properly:
    const cleanSeries: Record<string, number> = {};
    const start2023 = Date.UTC(2023, 0, 1);
    const start2024 = Date.UTC(2024, 0, 1);
    for (let i = 0; i < 365; i++) {
      const d23 = new Date(start2023 + i * 86400000).toISOString().slice(0, 10).replace(/-/g, "");
      const d24 = new Date(start2024 + i * 86400000).toISOString().slice(0, 10).replace(/-/g, "");
      cleanSeries[d23] = i < 300 ? 2 : 0;
      cleanSeries[d24] = i < 300 ? 3 : 0;
    }
    cleanSeries["20250101"] = -999; // invalid fill + incomplete year

    const res = aggregateNasaPowerDailySeries(cleanSeries);
    expect(res.validYears).toBe(2);
    expect(res.annualTotalsMm["2023"]).toBe(600);
    expect(res.annualTotalsMm["2024"]).toBe(900);
    expect(res.rainfallMmYr).toBe(750);
  });
});

describe("SoilGrids parser & USDA HSG mapping", () => {
  it("converts g/kg to percentages and derives texture & HSG", () => {
    const parsed = parseSoilGridsPayload({
      properties: {
        layers: [
          { name: "sand", depths: [{ label: "0-5cm", values: { mean: 620 } }] },
          { name: "silt", depths: [{ label: "0-5cm", values: { mean: 240 } }] },
          { name: "clay", depths: [{ label: "0-5cm", values: { mean: 140 } }] },
        ],
      },
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.sandPct).toBe(62);
    expect(parsed!.siltPct).toBe(24);
    expect(parsed!.clayPct).toBe(14);
    expect(parsed!.textureClass).toBe("Sandy Loam");
    expect(parsed!.hsg).toBe("B");
  });

  it("maps extreme sand and clay classes accurately", () => {
    expect(classifyUsdaSoilTexture(90, 5, 5)).toBe("Sand");
    expect(deriveHsgFromTexture("Sand")).toBe("A");
    expect(classifyUsdaSoilTexture(20, 25, 55)).toBe("Clay");
    expect(deriveHsgFromTexture("Clay")).toBe("D");
  });
});
