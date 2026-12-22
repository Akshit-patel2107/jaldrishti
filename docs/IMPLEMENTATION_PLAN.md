# JALDRISHTI — Implementation Plan (Phase 0)

> **Prime Directive**: Production-grade, real-working India-first geospatial & hydrological intelligence platform for Traditional Water Body Restoration. Zero mocks, zero synthetic telemetry, zero hardcoded KPI numbers, zero 3D cartoons. Every number in the UI traces to a real database record, real external API response with provenance, deterministic hydrological/financial computation, or user-submitted field measurement.

---

## 1. Repository & Runtime Architecture

- **Target Directory**: `c:\Users\akshi\OneDrive\Desktop\jaldrishti` (standalone repository, `git init` -> GitHub repo `jaldrishti`)
- **Framework**: Next.js 15 (App Router, `runtime = 'nodejs'` for Prisma/GeoTIFF/PDF routes) + React 19 + TypeScript 5 (`strict: true`, `noUncheckedIndexedAccess: true`)
- **Package Manager**: `npm` (`npm.cmd` on Windows PowerShell; `package-lock.json` committed)
- **Styling & UI**: Tailwind CSS v4 (or v3.4 pinned) + CSS design tokens + `class-variance-authority` + `clsx` + `tailwind-merge` + Radix UI primitives + Framer Motion + Lucide icons
- **Maps & Geo**: `maplibre-gl` (client-only dynamic import `ssr: false`), `@turf/turf`, `geotiff`, `pngjs`, `proj4`
- **Charts & PDF**: `recharts`, custom SVG radial gauges & CAD schematics, `@react-pdf/renderer` + `qrcode` for server-side DPR & MRV PDF generation
- **Database**: PostgreSQL 16 + PostGIS 3.4 via Prisma ORM + raw PostGIS SQL migrations (`CREATE EXTENSION IF NOT EXISTS postgis`)
- **Auth & Security**: Auth.js / NextAuth v5 (Credentials provider + `bcryptjs` cost 12, `httpOnly`, `sameSite=lax` session cookies, CSRF protection, server-side RBAC middleware, Zod validation on all inputs/outputs)
- **Testing**: Vitest (unit + integration), Playwright (E2E + responsive visual verification), `@axe-core/playwright` (WCAG 2.1 AA)

### Folder Structure
```text
jaldrishti/
├── app/
│   ├── (marketing)/page.tsx
│   ├── (auth)/login/page.tsx
│   ├── (app)/
│   │   ├── layout.tsx
│   │   ├── detection/page.tsx
│   │   ├── map/page.tsx
│   │   ├── waterbody/[id]/page.tsx
│   │   ├── pipeline/page.tsx
│   │   ├── validate/page.tsx
│   │   ├── monitor/[id]/page.tsx
│   │   ├── settings/page.tsx
│   │   └── verify/[sha256]/page.tsx
│   └── api/
│       ├── health/route.ts
│       ├── auth/[...nextauth]/route.ts (+ login/logout/me adapters)
│       ├── overview/route.ts
│       ├── districts/resolve/route.ts
│       ├── jobs/scan/route.ts
│       ├── jobs/[id]/route.ts
│       ├── jobs/worker/route.ts
│       ├── waterbodies/route.ts
│       ├── waterbodies/[id]/route.ts
│       ├── waterbodies/[id]/enrich/route.ts
│       ├── waterbodies/[id]/validate/route.ts
│       ├── waterbodies/[id]/monitor/route.ts
│       ├── plans/route.ts
│       ├── plans/optimize/route.ts
│       ├── plans/[id]/route.ts
│       ├── plans/[id]/export/route.ts
│       ├── monitor/[id]/run/route.ts
│       ├── mrv/certificate/route.ts
│       ├── mrv/verify/[sha256]/route.ts
│       ├── settings/rates/route.ts
│       ├── settings/assumptions/route.ts
│       └── audit/route.ts
├── components/
│   ├── glass/ (GlassCard, GlassNav, VerticalDock, TelemetryChip, ProvenanceBadge)
│   ├── hero/ (SplitWaterHero, WaterCausticsCanvas, HeroRecommendationCard)
│   ├── data/ (CircularGauge, KpiTile, ScoreBars, IndiaHotspotMap, BeforeAfterSlider)
│   ├── schematic/ (StepwellBlueprintSVG, RechargeFlowSVG)
│   ├── map/ (MapExplorer, MapFiltersDrawer)
│   ├── pipeline/ (BudgetOptimizer, RankedTable)
│   ├── validate/ (ValidationForm, OfflineSyncBanner)
│   ├── monitor/ (IndexChart, SceneTable, MrvCertificateButton)
│   └── states/ (ErrorState, EmptyState, Skeleton, Toast, ConfirmDialog)
├── lib/
│   ├── db.ts, auth.ts, rbac.ts, zod-schemas.ts, rate-limit.ts, audit.ts
│   ├── external/ (http.ts, overpass.ts, nominatim.ts, nasaPower.ts, soilGrids.ts, sentinelStac.ts, terrainTiles.ts)
│   ├── hydro/ (scsCn.ts, recharge.ts, cost.ts, scoring.ts, optimizer.ts, explain.ts, soil.ts)
│   ├── mrv/ (hash.ts, certificate.ts, pdf.tsx)
│   ├── geo/ (d8.ts, polygonSampling.ts, dedupe.ts)
│   └── cache/ (provenance.ts, jobQueue.ts)
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts (ADMIN user + cited baseline UnitRates & PlanningAssumptions ONLY)
│   └── migrations/
├── public/
│   ├── media/ (self-hosted verified real photography + ATTRIBUTION.md)
│   └── uploads/ (validated field photos, gitignored)
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── docs/ (IMPLEMENTATION_PLAN.md, ARCHITECTURE.md, DATA_SOURCES.md, FORMULAS.md, QA_CHECKLIST.md, RUNBOOK.md)
├── docker-compose.yml
└── .env.example
```

---

## 2. Database Schema (Prisma + PostGIS Raw SQL)

All IDs use `cuid()` or UUID; timestamps are UTC (`timestamptz`); spatial columns use EPSG:4326 via raw PostGIS migrations alongside Prisma `Unsupported("geometry(...)")` fields so Prisma Client remains strongly typed while spatial queries use parameterized `$queryRaw`.

### Enums
- `UserRole`: `ADMIN`, `GOVT_PLANNER`, `CSR_FUNDER`, `FIELD_VALIDATOR`, `VIEWER`
- `WaterBodySource`: `OSM`, `GEOJSON_UPLOAD`, `MANUAL_SURVEY`
- `WaterBodyType`: `BAOLI`, `TANK`, `KUND`, `ERI`, `AHAR`, `POND`, `RESERVOIR`, `OTHER`
- `WaterBodyStatus`: `DETECTED`, `ENRICHED`, `VALIDATED`, `PLANNED`, `RESTORED`, `MONITORING`
- `MeasurementKind`: `GROUNDWATER_DEPTH`, `SILTATION_SURVEY`, `ENCROACHMENT_SURVEY`, `STRUCTURAL_ASSESSMENT`, `COMMUNITY_VALIDATION`
- `JobStatus`: `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `PARTIAL`
- `ValidatorRole`: `PANCHAYAT`, `NGO`, `SHG`, `GOVT`, `CITIZEN`

### Models & Indexes
1. **User**: `id`, `email` (unique), `passwordHash`, `name`, `role` (`UserRole`), `createdAt`, `updatedAt`
2. **District**: `id`, `state`, `name`, `slug` (unique), `boundary` (`Unsupported("geometry(MultiPolygon,4326)")?`), `centroidLat`, `centroidLng`, `osmRelationId`, `createdAt`, `updatedAt`. Index: `GiST(boundary)`.
3. **WaterBody**: `id`, `osmId` (unique nullable), `source` (`WaterBodySource`), `sourceUrl`, `name`, `localName`, `type` (`WaterBodyType`), `state`, `districtId` (FK), `block`, `lat`, `lng`, `geometry` (`Unsupported("geometry(Geometry,4326)")`), `areaM2`, `catchmentAreaM2?`, `elevationM?`, `slopePct?`, `soilSandPct?`, `soilSiltPct?`, `soilClayPct?`, `soilHsg?`, `soilTextureClass?`, `rainfallMmYr?`, `rainfallPeriodStart?`, `rainfallPeriodEnd?`, `groundwaterDepthPreM?`, `encroachmentPct?`, `siltationPct?`, `structuralCondition?` (1–5), `communityDependency?` (1–5), `status` (`WaterBodyStatus`), `lastSentinelSceneId?`, `lastSentinelDate?`, `lastNdwi?`, `lastNdvi?`, `lastWaterSpreadM2?`, `provenanceJson`, `createdAt`, `updatedAt`. Indexes: `GiST(geometry)`, `UNIQUE(osmId)`, `(districtId, status, type)`.
4. **SiteMeasurement**: `id`, `waterBodyId` (FK), `kind` (`MeasurementKind`), `valueJson`, `source`, `measuredAt`, `enteredByUserId?`, `createdAt`. Index: `(waterBodyId, kind, measuredAt)`.
5. **ExternalFetchCache**: `id`, `provider`, `requestKey` (unique), `requestUrl`, `statusCode`, `payloadJson`, `fetchedAt`, `expiresAt`, `errorText?`. Index: `(provider, expiresAt)`.
6. **DetectionJob**: `id`, `requestedByUserId` (FK), `scopeJson`, `status` (`JobStatus`), `stage`, `progressJson`, `statsJson`, `errorText?`, `startedAt?`, `finishedAt?`, `createdAt`.
7. **WaterIndexObservation**: `id`, `waterBodyId` (FK), `provider` (`SENTINEL_2_L2A`), `sceneId`, `acquiredAt`, `cloudCoverPct`, `ndwiMean`, `ndviMean`, `mndwiMean?`, `waterSpreadM2`, `sampleCount`, `processingVersion`, `assetsJson`, `provenanceJson`, `createdAt`. Unique: `(waterBodyId, sceneId)`.
8. **UnitRate**: `id`, `code`, `label`, `unit`, `rateInr`, `state?`, `effectiveFrom`, `sourceCitation`, `isActive`, `updatedByUserId?`, `updatedAt`. Index: `(code, state, isActive)`.
9. **PlanningAssumption**: `id`, `key` (unique), `valueNumeric`, `unit`, `sourceNote`, `effectiveFrom`, `updatedAt`.
10. **ScoreSnapshot**: `id`, `waterBodyId` (FK), `rechargeM3Yr`, `costInr`, `costPerM3Inr`, `rechargePotentialScore`, `costEfficiencyScore`, `feasibilityScore`, `communityScore`, `encroachmentRiskScore`, `compositeScore`, `rankInDistrict`, `explanationJson`, `formulaVersion`, `inputsHash`, `computedAt`. Index: `(waterBodyId, computedAt DESC)`.
11. **CommunityValidation**: `id`, `waterBodyId` (FK), `validatorUserId` (FK), `validatorName`, `role` (`ValidatorRole`), `lat`, `lng`, `gpsAccuracyM`, `photoPath`, `photoSha256`, `encroachmentFlag`, `dependencyFlag`, `siltationObservedPct?`, `notes`, `submittedOfflineAt`, `syncedAt`, `idempotencyKey` (unique), `createdAt`.
12. **RestorationPlan** + **PlanItem**: `RestorationPlan` (`id`, `name`, `districtId` FK, `budgetInr`, `objective`, `selectedJson`, `totalCostInr`, `expectedRechargeM3Yr`, `weightedCostPerM3Inr`, `algorithmVersion`, `createdByUserId`, `createdAt`); `PlanItem` (`id`, `planId` FK, `waterBodyId` FK, `rank`, `costInr`, `rechargeM3Yr`, `score`).
13. **MonitoringRun**: `id`, `waterBodyId` (FK), `dateFrom`, `dateTo`, `baselineSceneId`, `currentSceneId`, `deltaNdwi`, `deltaNdvi`, `deltaWaterSpreadM2`, `estimatedRechargeDeltaM3Yr`, `alertsJson`, `status`, `provenanceJson`, `createdAt`.
14. **MrvCertificate**: `id`, `waterBodyId` (FK), `monitoringRunId?` (FK), `certificateNo` (unique), `canonicalPayloadJson`, `sha256` (unique), `issuedByUserId` (FK), `issuedAt`, `pdfPath`, `verificationUrl`.
15. **AuditLog**: `id`, `userId?`, `action`, `entityType`, `entityId`, `metaJson`, `ip`, `createdAt`.
16. **Job**: `id`, `type`, `payloadJson`, `status` (`JobStatus`), `attempts`, `runAfter`, `lockedAt?`, `errorText?`, `createdAt`, `updatedAt`.

### Raw PostGIS Migration SQL
```sql
CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE "District"
  ADD COLUMN IF NOT EXISTS boundary geometry(MultiPolygon, 4326);
CREATE INDEX IF NOT EXISTS district_boundary_gist
  ON "District" USING GIST (boundary);

ALTER TABLE "WaterBody"
  ADD COLUMN IF NOT EXISTS geometry geometry(Geometry, 4326);
CREATE INDEX IF NOT EXISTS waterbody_geometry_gist
  ON "WaterBody" USING GIST (geometry);
```

---

## 3. External Data Adapter Contracts & Rate Limits (`/lib/external/*`)

All outbound HTTP goes through `/lib/external/http.ts`:
- Timeout: 25s standard (45s for Overpass/COG reads) via `AbortController`
- Header: `User-Agent: JALDRISHTI/1.0 (https://jaldrishti.org; ops@jaldrishti.org)`
- Retries: max 3 attempts, exponential backoff `base * 2^attempt + randomJitter(0..400ms)` on 429/5xx/network errors
- Circuit breaker: per-provider failure counter; opens for 60s after 5 consecutive failures; returns structured `PROVIDER_CIRCUIT_OPEN` with last cached real response fallback if available (flagged `stale: true` with timestamp)
- Cache: `ExternalFetchCache` keyed by deterministic SHA-256 `requestKey`, storing `requestUrl`, `statusCode`, `payloadJson`, `fetchedAt`, `expiresAt`, `errorText`

| Provider | Endpoint | Rate Limit | Cache TTL | Validation & Output |
| :--- | :--- | :--- | :--- | :--- |
| **Nominatim** | `nominatim.openstreetmap.org/search` | 1 req / 1.1s | 30 days | Zod array; extracts `osm_id`, `geojson` (MultiPolygon), centroid lat/lng |
| **Overpass** | `overpass-api.de/api/interpreter` (fallback `overpass.kumi.systems`) | 1 req / 5s | 7 days | Zod OSM JSON; Turf geodesic `areaM2`; 25m+type dedupe; max 2000 structures/job |
| **NASA POWER** | `power.larc.nasa.gov/api/temporal/daily/point` (`PRECTOTCORR`) | 2 req / sec | 30 days | Last 5 full calendar years; filters `< -900` / `> 900`; returns daily series + mean `rainfallMmYr` |
| **ISRIC SoilGrids** | `rest.isric.org/soilgrids/v2.0/properties/query` (`sand,silt,clay`, `0-5cm`) | 2 req / sec | 90 days | Converts g/kg -> %; derives USDA texture & HSG (`A/B/C/D`) with method note |
| **AWS Terrain** | `s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` | 8 req / sec | 90 days (tile) | `z=13` (z=12 if bbox > 2km2), 3x3..7x7 tile window; RGB -> `(R*256+G+B/256)-32768`; Horn 3x3 slope %; D8 flow accumulation + 500m upslope depression fallback |
| **Sentinel-2 STAC + COG** | `earth-search.aws.element84.com/v1/search` + AWS COGs (`B03,B04,B08,B11`) | 3 req / sec | 24h (search) | `eo:cloud_cover < 30`; `geotiff` range window read; scale `0.0001`; up to 2,000 polygon-masked points; NDVI/NDWI/MNDWI; `NO_VALID_SCENE` if empty |

---

## 4. Hydrological, Cost, Scoring, Optimizer & MRV Engine (`/lib/hydro/*`, `/lib/mrv/*`)

### 4.1 Hydrological Formulas (`formulaVersion = "HYDRO_V1_2026"`)
1. **Soil Texture & HSG (`/lib/hydro/soil.ts`)**:
   - USDA texture triangle classification from `%sand`, `%silt`, `%clay`
   - Derived HSG mapping: `SAND`/`LOAMY_SAND` -> `A`; `SANDY_LOAM`/`LOAM`/`SILT_LOAM`/`SILT` -> `B`; `SANDY_CLAY_LOAM`/`CLAY_LOAM`/`SILTY_CLAY_LOAM` -> `C`; `SANDY_CLAY`/`SILTY_CLAY`/`CLAY` -> `D` (labeled `"Derived HSG from SoilGrids 0-5cm texture"`).
2. **SCS-CN Daily Runoff (`/lib/hydro/scsCn.ts`)**:
   - Land-cover class mapped from OSM tags (`water`/`wetland`/`urban`/`cropland`/`scrub`/`bare` + editable `DEFAULT_CN_LAND_COVER` assumption if unmapped) + HSG (`A..D`) -> TR-55 Curve Number `CN`.
   - $S = \frac{25400}{\text{CN}} - 254$ (mm), $I_a = 0.2 \cdot S$ (mm).
   - For each valid daily NASA POWER precipitation $P_d$ (mm):
     $$Q_d = \begin{cases} \frac{(P_d - I_a)^2}{P_d - I_a + S} & P_d > I_a \\ 0 & P_d \le I_a \end{cases}$$
   - Mean annual runoff $\text{annualRunoffMm} = \frac{1}{N_{\text{years}}} \sum Q_d$.
   - Slope adjustment: $\text{slopeFactor} = 1 + \min(\frac{\text{slopePct}}{100}, 0.35)$.
   - $\text{runoffM3Yr} = \text{catchmentAreaM2} \cdot \frac{\text{annualRunoffMm}}{1000} \cdot \text{slopeFactor}$.
3. **Recharge Potential (`/lib/hydro/recharge.ts`)**:
   - Required real inputs check: `areaM2`, `catchmentAreaM2`, `slopePct`, `soilHsg`, `rainfallMmYr`, `siltationPct`, `encroachmentPct`, `structuralCondition`, `communityDependency`. If any required input is `null`, return status `ENRICHMENT_INCOMPLETE` with exact `missingFields[]` — **never compute or rank silently with guessed survey fields**.
   - $\text{availableWaterMm} = \max(0, \text{rainfallMmYr} - \text{annualRunoffMm} - \text{etProxyMm})$ (`etProxyMm` from `PlanningAssumption` `ET_PROXY_MM`).
   - $\text{infiltrationFactor} = f(\text{HSG})$ (`A: 0.32, B: 0.24, C: 0.16, D: 0.10`, documented in `/docs/FORMULAS.md`).
   - $\text{rechargeCatchmentM3} = \text{catchmentAreaM2} \cdot \frac{\text{availableWaterMm}}{1000} \cdot \text{infiltrationFactor} \cdot \min(1.15, \text{slopeFactor})$.
   - $\text{directCaptureM3} = \text{areaM2} \cdot \text{assumedStorageDepthM} \cdot \text{captureEfficiency} \cdot (1 - \text{siltationLoss}) \cdot (1 - \text{encroachmentLoss})$.
   - $\text{conditionFactor} = 0.55 + 0.1125 \cdot (\text{structuralCondition} - 1)$ (ranges 0.55 at condition 1 to 1.00 at condition 5).
   - $\text{rechargeM3Yr} = (\text{rechargeCatchmentM3} + \text{directCaptureM3}) \cdot (1 - 0.5 \cdot \text{siltationLoss}) \cdot (1 - 0.5 \cdot \text{encroachmentLoss}) \cdot \text{conditionFactor}$.

### 4.2 Restoration Cost (`/lib/hydro/cost.ts`)
- Reads active `UnitRate` rows (state override if present, else national baseline) and `PlanningAssumption` rows (`AVG_SILT_DEPTH_M`, `CONTINGENCY_PCT`, etc.):
  - `siltVolumeM3 = areaM2 * AVG_SILT_DEPTH_M * (siltationPct / 100)`
  - `desiltationInr = siltVolumeM3 * DESILTATION_PER_M3`
  - `conditionCostMult = 1 + (5 - structuralCondition) * 0.25`
  - `structuralRepairInr = areaM2 * STRUCTURAL_REPAIR_PER_M2 * conditionCostMult`
  - `inletOutletInr = INLET_OUTLET_REPAIR_LS`
  - `fencingInr = 4 * sqrt(areaM2) * FENCING_PER_M` (or actual polygon perimeter when available)
  - `plantationInr = (areaM2 / 10000) * PLANTATION_PER_HA`
  - `subtotalInr = desiltationInr + structuralRepairInr + inletOutletInr + fencingInr + plantationInr`
  - `totalCostInr = Math.round((subtotalInr * (1 + CONTINGENCY_PCT / 100)) / 1000) * 1000`
  - `costPerM3Inr = rechargeM3Yr > 0 ? totalCostInr / rechargeM3Yr : Infinity`

### 4.3 Cohort Scoring (`/lib/hydro/scoring.ts`)
- Eligible cohort: all sites in `districtId` with complete required inputs.
- `rechargePotentialScore`: cohort percentile rank of `rechargeM3Yr` (100 if `N = 1`).
- `costEfficiencyScore`: cohort percentile rank of `1 / costPerM3Inr`.
- `feasibilityScore`: `0.5 * ((structuralCondition - 1) / 4 * 100) + 0.25 * (100 - siltationPct) + 0.25 * (100 - encroachmentPct)`.
- `communityScore`: `((communityDependency - 1) / 4) * 100`.
- `encroachmentRiskScore`: `clamp(encroachmentPct, 0, 100)`.
- `compositeScore = 0.30*rechargePotentialScore + 0.25*costEfficiencyScore + 0.15*feasibilityScore + 0.15*communityScore + 0.15*(100 - encroachmentRiskScore)`.
- Stores SHA-256 `inputsHash`, `formulaVersion`, top 3 positive drivers, top 2 risk factors, and full assumption trace in `explanationJson`.

### 4.4 Budget Optimizer (`/lib/hydro/optimizer.ts`)
- `algorithmVersion = "KNAPSACK_DP_V1"`
- Step size: `INR 10,000` (or `INR 100,000` when `budgetInr > 500_000_000`); max `20,000` DP units (falls back to exact branch-and-bound sorted by recharge/cost density if units exceed 20,000).
- Maximizes `sum(rechargeM3Yr)` subject to `sum(costInr) <= budgetInr`, deterministic tie-breaking by higher `compositeScore`, lower `costPerM3Inr`, and ascending `id`.

### 4.5 MRV Canonical Hashing (`/lib/mrv/hash.ts`)
- Recursive object key sorting + fixed 6-decimal rounding on floats -> `JSON.stringify` -> `crypto.createHash('sha256').update(canonical).digest('hex')`.
- Includes `waterBodyId`, `geometrySha256`, baseline & current Sentinel scene IDs/hrefs/dates/cloud/sampleCounts, `formulaVersion`, inputs, deltas, `issuedAt`, `issuedByUserId`.

---

## 5. API Contracts & RBAC Matrix

| Route | Method | Allowed Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | DB + PostGIS connectivity check |
| `/api/auth/login`, `/logout`, `/me` | `POST`, `GET` | Public / Auth | Credentials login, session check |
| `/api/overview` | `GET` | Public (read-only aggregates) | Real DB aggregates for homepage |
| `/api/districts/resolve` | `POST` | `GOVT_PLANNER`, `ADMIN` | Nominatim district lookup + cache |
| `/api/jobs/scan` | `POST` | `GOVT_PLANNER`, `ADMIN` | Queue & kick off DetectionJob |
| `/api/jobs/[id]` | `GET` | Auth | Real job progress, stage, stats, errors |
| `/api/waterbodies` | `GET` | Auth (or public read-only summary) | Filterable/paginated WaterBody list |
| `/api/waterbodies/[id]` | `GET` | Auth / Public summary | Full detail, score, provenance, observations |
| `/api/waterbodies/[id]/enrich` | `POST` | `GOVT_PLANNER`, `ADMIN` | Re-run real NASA/Soil/Terrain/Sentinel |
| `/api/waterbodies/[id]/validate` | `POST` | `FIELD_VALIDATOR`, `GOVT_PLANNER`, `ADMIN` | Multipart GPS+photo survey, idempotent |
| `/api/waterbodies/[id]/monitor` | `GET` | Auth | Sentinel time series + MonitoringRuns |
| `/api/plans/optimize` | `POST` | `GOVT_PLANNER`, `CSR_FUNDER`, `ADMIN` | Run knapsack optimizer (dry-run or save) |
| `/api/plans`, `/api/plans/[id]` | `POST`, `GET` | `GOVT_PLANNER`, `CSR_FUNDER`, `ADMIN` | Persist & fetch RestorationPlan |
| `/api/plans/[id]/export` | `GET` | `GOVT_PLANNER`, `CSR_FUNDER`, `ADMIN` | Stream real `csv`, `geojson`, or `pdf` DPR |
| `/api/monitor/[id]/run` | `POST` | `GOVT_PLANNER`, `CSR_FUNDER`, `ADMIN` | Compute Sentinel before/after MRV deltas |
| `/api/mrv/certificate` | `POST` | `GOVT_PLANNER`, `CSR_FUNDER`, `ADMIN` | Issue signed SHA-256 MRV PDF + DB row |
| `/api/mrv/verify/[sha256]` | `GET` | Public | Public hash recomputation & record verify |
| `/api/settings/rates`, `/assumptions` | `GET`, `PUT` | `ADMIN` (PUT), Auth (GET) | View/edit cited UnitRates & Assumptions |
| `/api/audit` | `GET` | `ADMIN` | Paginated AuditLog inspection |

---

## 6. Design System Tokens, Component Tree & Page Layouts

### Design Tokens
- **Palette**: Abyss `#04151B`, Deep `#07222B`, Panel `#0B3240`, Teal `#0E4A5C`, Mid `#146B80`, Cyan Energy `#38BDF8`, Aqua `#5EEAD4`, Ice `#7DD3FC`, Recharge Lime `#A3E635`, Lime Deep `#84CC16`, Sandstone `#D97706`, Amber `#F59E0B`, Warning `#F59E0B`, Critical `#EF4444`, Success `#22C55E`, Ink Light `#F8FAFC`, Ink Muted `#CBD5E1`, Dark Text `#082F49`.
- **Glass Surfaces**: Dark glass (`rgba(8,28,36,0.58)`, `backdrop-filter: blur(22px) saturate(140%)`, `border: 1px solid rgba(255,255,255,0.14)`, top inset highlight); Light glass (`rgba(255,255,255,0.72)`, `blur(20px)`, `border: 1px solid rgba(255,255,255,0.65)`).
- **Typography**: `Bebas Neue` (`--font-display`) uppercase `line-height: 0.88`, `clamp(3.5rem, 9vw, 10rem)`; `Plus Jakarta Sans` (`--font-sans`); `JetBrains Mono` (`--font-mono`, `tabular-nums`).
- **Real Media Assets (`/public/media/`)**: Self-hosted verified CC0/Unsplash/Wikimedia high-res photography for Indian stepwells (Chand Baori / Rani ki Vav), aerial ocean/water surface, drought cracked earth, restored monsoon tank, satellite terrain, plus `/public/media/ATTRIBUTION.md`.
- **Motion**: `WaterCausticsCanvas` (2D Canvas, DPR<=2, ResizeObserver, IntersectionObserver pause, reduced-motion static fallback), Ken Burns `24s` transform-only hero, Framer Motion radial gauge spring, animated SVG recharge flow paths, zero layout-thrashing animations.

### Pages
1. `/` (Marketing + Live Overview): `FloatingGlassNav` + `SplitWaterHero` (`JAL` solid + `DRISHTI` water-masked, 01/03 mode switcher, `PrimaryRecommendationCard`, `CircularGauge`) + below-fold SeaGuard split-waterline bento (real KPIs, `IndiaHotspotMap`, `IndexChart`, live validation feed, `BudgetOptimizer` preview) + 3-step loop + `BeforeAfterSlider` + footer.
2. `/detection`: District resolver (Nominatim) + bbox draw -> async `DetectionJob` live stage tracker + ingested structures table.
3. `/map`: Full-bleed MapLibre GL JS + floating `MapFiltersDrawer` + right slide-over detail drawer + accessible keyboard table fallback.
4. `/waterbody/[id]`: Photo/Sentinel header + `CircularGauge` + 5 `ScoreBars` + `StepwellBlueprintSVG` + climate/soil/DEM/Sentinel facts with `ProvenanceBadge` + itemized `UnitRate` cost table + validations + monitoring chart + DPR export.
5. `/pipeline`: District & budget config -> live knapsack optimizer -> ranked table + map preview + save plan + CSV/GeoJSON/PDF DPR export.
6. `/validate`: Mobile-first (`390px`, >=44px targets) validation queue + GPS capture + client-compressed photo upload + IndexedDB offline queue & sync banner.
7. `/monitor/[id]`: Baseline vs current Sentinel-2 scene selector -> compute deltas -> `IndexChart` + `SceneTable` + `MrvCertificateButton`.
8. `/settings`: Admin editor for `UnitRate` & `PlanningAssumption` with source citations, provider health checks, users/RBAC, `AuditLog` viewer.
9. `/verify/[sha256]`: Public MRV certificate verification page showing canonical payload, recomputed SHA-256 match status, Sentinel scene links, PDF download.

---

## 7. Test Plan & QA Definition of Done

- **Unit Tests (Vitest)**: SCS-CN daily runoff, NASA POWER fill-value filter & annual mean, SoilGrids g/kg->% & HSG mapping, Terrarium RGB decode & D8 catchment, NDWI/NDVI/MNDWI pixel math, recharge completeness guard & exact formula, cost breakdown & rounding, percentile cohort scoring, 0/1 knapsack vs brute-force on `N <= 15`, MRV canonical hash determinism, 25m spatial dedupe.
- **Integration Tests (Vitest)**: Zod schema enforcement, RBAC matrix (401/403 checks), idempotent validation upload + photo SHA-256, CSV/GeoJSON/PDF export integrity, external adapter caching/circuit-breaker with test-only HTTP mocks.
- **E2E & Visual (Playwright)**: Auth login -> district resolve -> scan job -> map filter -> site detail -> GPS/photo validation -> budget optimize -> MRV run & PDF/verify -> responsive screenshots at `390x844`, `768x1024`, `1280x800`, `1440x900`, `1920x1080` asserting zero horizontal overflow, zero console/hydration errors, and `@axe-core/playwright` zero critical/serious violations.

---

## 8. Key Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| **PostgreSQL 16 + PostGIS 3.4 unavailable locally** (Docker & `psql` not installed on host) | Provide `docker-compose.yml` + support any `DATABASE_URL` (Supabase Postgres with `postgis` extension, Neon, or local Postgres+PostGIS). |
| **Overpass API throttling / 504 timeouts** | Multi-mirror fallback (`overpass-api.de` -> `overpass.kumi.systems`), 90s QL timeout, 5s request spacing, 7-day DB cache, partial-job reporting. |
| **ISRIC SoilGrids intermittent 503** | 3x exponential backoff + jitter, circuit breaker, 90-day cache, explicit `ENRICHMENT_INCOMPLETE` + retry UI (never fabricated soil values). |
| **Sentinel-2 COG bandwidth / large polygons** | Bounding window range-requests via `geotiff`, cap polygon sampling to <=2,000 points, skip scenes >30% cloud cover. |
| **Windows PowerShell `.ps1` execution policy blocks `npm`/`npx`** | Execute package scripts via `npm.cmd` and `npx.cmd`; document in `RUNBOOK.md`. |
