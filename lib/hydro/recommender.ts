export interface RecommenderSiteInput {
  type: string;
  areaM2: number;
  slopePct: number | null;
  siltationPct: number | null;
  encroachmentPct: number | null;
  structuralCondition: number | null;
  communityDependency: number | null;
  soilHsg: string | null;
  rainfallMmYr: number | null;
}

export interface RestorationIntervention {
  code: string;
  title: string;
  priority: "HIGH" | "MEDIUM" | "STANDARD";
  reasoning: string;
  estimatedImpactNote: string;
  maintenanceCadence: string;
}

export function generateRestorationRecommendations(
  site: RecommenderSiteInput
): {
  modeledEstimateLabel: string;
  interventions: RestorationIntervention[];
} {
  const interventions: RestorationIntervention[] = [];
  const silt = site.siltationPct ?? 0;
  const enc = site.encroachmentPct ?? 0;
  const cond = site.structuralCondition ?? 3;
  const slope = site.slopePct ?? 1.5;

  if (silt >= 20) {
    interventions.push({
      code: "DESILTING",
      title: "Targeted Basin Desilting & Silt Trap Installation",
      priority: silt >= 40 ? "HIGH" : "MEDIUM",
      reasoning: `Observed siltation of ${silt.toFixed(0)}% restricts live storage volume and clogs percolation pores.`,
      estimatedImpactNote: `Restores ~${Math.round(site.areaM2 * 1.2 * (silt / 100)).toLocaleString("en-IN")} m3 live capacity (modeled estimate).`,
      maintenanceCadence: "Pre-monsoon silt trap clearing every May",
    });
  }

  if (cond <= 3) {
    interventions.push({
      code: "BUND_MASONRY",
      title:
        site.type === "BAOLI" || site.type === "KUND"
          ? "Lime-Mortar Stepwell Masonry & Retaining Wall Stabilization"
          : "Earthen Bund Strengthening & Stone Pitching",
      priority: cond <= 2 ? "HIGH" : "MEDIUM",
      reasoning: `Structural condition rated ${cond}/5; masonry/embankment leaks accelerate post-monsoon drawdown loss.`,
      estimatedImpactNote: "Reduces structural seepage & breach risk during peak monsoon inflow.",
      maintenanceCadence: "Annual post-monsoon mortar & weir inspection",
    });
  }

  if (slope >= 2.5 || site.soilHsg === "C" || site.soilHsg === "D") {
    interventions.push({
      code: "RECHARGE_TRENCHES",
      title: "Contour Recharge Trenches & Percolation Bore Shafts",
      priority: "HIGH",
      reasoning: `Catchment slope (${slope.toFixed(1)}%) and HSG ${site.soilHsg ?? "C/D"} indicate high surface runoff velocity needing infiltration arrest.`,
      estimatedImpactNote: "Increases vertical aquifer percolation by an estimated 18–28%.",
      maintenanceCadence: "Filter media flushing every 2 years",
    });
  }

  if (enc >= 10) {
    interventions.push({
      code: "BOUNDARY_DEMARCATION",
      title: "Perimeter Demarcation, Fencing & Feeder Channel Clearance",
      priority: enc >= 25 ? "HIGH" : "MEDIUM",
      reasoning: `Encroachment level (${enc.toFixed(0)}%) threatens feeder channel inflow paths and buffer zone integrity.`,
      estimatedImpactNote: "Protects catchment runoff connectivity and prevents solid waste dumping.",
      maintenanceCadence: "Quarterly Panchayat boundary audit",
    });
  }

  interventions.push({
    code: "VEGETATION_CATCHMENT",
    title: "Riparian Native Plantation & Inlet/Outlet Weir Rehabilitation",
    priority: "STANDARD",
    reasoning: `Vegetative bunding stabilizes topsoil along feeder channels under ${site.rainfallMmYr ? `${site.rainfallMmYr.toFixed(0)} mm/yr` : "monsoon"} rainfall.`,
    estimatedImpactNote: "Reduces incoming sediment load by ~20–30% over 3 seasons.",
    maintenanceCadence: "Seasonal weed/invasive biomass clearing",
  });

  return {
    modeledEstimateLabel: "MODELLED_RECOMMENDATION_FROM_OBSERVED_METRICS",
    interventions,
  };
}
