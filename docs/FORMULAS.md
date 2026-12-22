# JALDRISHTI — Hydrological, Cost, Scoring & Optimizer Formulas (`HYDRO_V1_2026`)

## 1. Soil Texture & Derived HSG (`/lib/hydro/soil.ts`)
- Sand, silt, and clay percentages (`0-5cm` ISRIC SoilGrids) are classified into USDA texture classes.
- Derived Hydrologic Soil Group (HSG) & infiltration factors:
  - **Group A** (`Sand`, `Loamy Sand`): `infiltrationFactor = 0.32`
  - **Group B** (`Sandy Loam`, `Loam`, `Silt Loam`, `Silt`): `infiltrationFactor = 0.24`
  - **Group C** (`Sandy Clay Loam`, `Clay Loam`, `Silty Clay Loam`): `infiltrationFactor = 0.16`
  - **Group D** (`Sandy Clay`, `Silty Clay`, `Clay`): `infiltrationFactor = 0.10`

## 2. SCS Curve Number Runoff (`/lib/hydro/scsCn.ts`)
- $S = \frac{25400}{\text{CN}} - 254$ (mm), $I_a = 0.2 \cdot S$ (mm)
- Daily runoff for precipitation $P_d > I_a$: $Q_d = \frac{(P_d - I_a)^2}{P_d - I_a + S}$
- $\text{slopeFactor} = 1 + \min\left(\frac{\text{slopePct}}{100}, 0.35\right)$
- $\text{runoffM3Yr} = \text{catchmentAreaM2} \cdot \frac{\text{annualRunoffMm}}{1000} \cdot \text{slopeFactor}$

## 3. Recharge Potential (`/lib/hydro/recharge.ts`)
- **Strict Completeness Guard**: If any of `areaM2`, `catchmentAreaM2`, `slopePct`, `soilHsg`, `rainfallMmYr`, `siltationPct`, `encroachmentPct`, `structuralCondition`, or `communityDependency` is missing, the site is flagged `ENRICHMENT_INCOMPLETE` and excluded from ranking.
- $\text{availableWaterMm} = \max(0, \text{rainfallMmYr} - \text{annualRunoffMm} - \text{ET\_PROXY\_MM})$
- $\text{rechargeCatchmentM3} = \text{catchmentAreaM2} \cdot \frac{\text{availableWaterMm}}{1000} \cdot \text{infiltrationFactor} \cdot \min(1.15, \text{slopeFactor})$
- $\text{directCaptureM3} = \text{areaM2} \cdot \text{STORAGE\_DEPTH\_M} \cdot \text{CAPTURE\_EFFICIENCY} \cdot (1 - \text{siltationLoss}) \cdot (1 - \text{encroachmentLoss})$
- $\text{conditionFactor} = 0.55 + 0.1125 \cdot (\text{structuralCondition} - 1)$
- $\text{rechargeM3Yr} = (\text{rechargeCatchmentM3} + \text{directCaptureM3}) \cdot (1 - 0.5 \cdot \text{siltationLoss}) \cdot (1 - 0.5 \cdot \text{encroachmentLoss}) \cdot \text{conditionFactor}$

## 4. Itemized Cost (`/lib/hydro/cost.ts`)
- $\text{siltVolumeM3} = \text{effectiveAreaM2} \cdot \text{AVG\_SILT\_DEPTH\_M} \cdot \frac{\text{siltationPct}}{100}$
- $\text{conditionCostMultiplier} = 1 + (5 - \text{structuralCondition}) \cdot 0.25$
- Sum of active `UnitRate` components (`DESILTATION_PER_M3`, `STRUCTURAL_REPAIR_PER_M2`, `INLET_OUTLET_REPAIR_LS`, `FENCING_PER_M`, `PLANTATION_PER_HA`) plus `CONTINGENCY_PCT`, rounded to nearest `INR 1,000`.

## 5. Cohort Scoring (`/lib/hydro/scoring.ts`)
$$\text{Composite} = 0.30 \cdot P(\text{Recharge}) + 0.25 \cdot P\left(\frac{1}{\text{Cost/m}^3}\right) + 0.15 \cdot \text{Feasibility} + 0.15 \cdot \text{Community} + 0.15 \cdot (100 - \text{Encroachment})$$

## 6. Budget Optimizer (`/lib/hydro/optimizer.ts`)
- Exact 0/1 Knapsack Dynamic Programming discretized to `INR 10,000` units (`INR 100,000` when budget > `INR 50 Cr`), falling back to exact Branch-and-Bound if DP units exceed `20,000`.
