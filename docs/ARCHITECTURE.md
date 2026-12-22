# JALDRISHTI — System Architecture

## 1. Overview
JALDRISHTI is a full-stack geospatial and hydrological intelligence platform for discovering, evaluating, optimising, and verifying the restoration of traditional water bodies across India (baolis/stepwells, tanks, kunds, eris, ahars, ponds, and reservoirs).

## 2. Technology Stack
- **Frontend & Server**: Next.js 14 App Router (`runtime = "nodejs"` for Prisma, GeoTIFF COG reading, PNG decoding, and React-PDF rendering), React 18, TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`), Tailwind CSS, Framer Motion, Recharts, MapLibre GL JS (client-only `ssr: false`).
- **Database**: PostgreSQL + PostGIS (`extensions` schema, EPSG:4326 geometries with GiST spatial indexes) accessed via Prisma ORM + `@prisma/adapter-pg` (`pg` Pool).
- **Authentication & Authorization**: NextAuth v4 Credentials provider (`bcryptjs` cost 12, JWT strategy, `httpOnly`, `sameSite=lax`), server-side CSRF origin validation, and strict RBAC capability checks (`ADMIN`, `GOVT_PLANNER`, `CSR_FUNDER`, `FIELD_VALIDATOR`, `VIEWER`).
- **Validation & Auditing**: Zod schemas on all API routes and external API payloads; `AuditLog` persistence on every mutation.

## 3. Core Data Flow
1. **Boundary Resolution (`/api/districts/resolve`)**: Resolves district MultiPolygon/BBox via OpenStreetMap Nominatim (`1 req / 1.1s`), persists `District.boundary` in PostGIS.
2. **Structure Discovery (`/api/jobs/scan`)**: Queries OpenStreetMap Overpass mirrors (`overpass-api.de`, fallback `overpass.kumi.systems`), classifies traditional water body types from OSM tags, deduplicates within `25m` preferring polygons over points, computes geodesic area via Turf, and stores `WaterBody` rows.
3. **Multi-Source Enrichment (`/api/waterbodies/[id]/enrich`)**:
   - **NASA POWER**: 5-year daily `PRECTOTCORR` precipitation series.
   - **ISRIC SoilGrids v2**: `0-5cm` sand/silt/clay -> USDA texture -> Hydrologic Soil Group (`A/B/C/D`).
   - **AWS Terrarium DEM**: 3x3 elevation tiles (`z=12/13`) -> 3x3 Horn slope % -> D8 steepest-descent flow accumulation + 500m upslope depression fallback.
   - **Sentinel-2 L2A COGs**: Element84 Earth Search STAC search (`cloud < 30%`) -> `geotiff` bounding-window raster reads -> polygon-masked NDWI, NDVI, MNDWI, and surface water spread.
4. **Hydrological Scoring & Budget Optimization**: Computes SCS-CN runoff, aquifer recharge potential (`ENRICHMENT_INCOMPLETE` guard if survey data is missing), itemized INR restoration costs from cited `UnitRate` & `PlanningAssumption` tables, cohort percentile composite scores, and exact 0/1 knapsack DP / branch-and-bound budget allocation.
5. **Ground-Truth & MRV Certification**: Mobile-first field validation with GPS, photo SHA-256, and IndexedDB offline queue; Sentinel-2 before/after monitoring runs; deterministic canonical SHA-256 MRV PDF certificates verifiable publicly at `/verify/[sha256]`.
