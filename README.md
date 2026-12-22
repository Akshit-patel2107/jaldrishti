# JALDRISHTI

**India-first AI + Geospatial Intelligence Platform for Traditional Water Body Restoration & Hydro-MRV**

> *"India is losing its ancient water infrastructure before anyone has mapped it — JALDRISHTI finds what can still be saved, ranks it by recharge impact per rupee, and proves the outcome."*

## Core Capabilities
- **Real Structure Discovery (`/detection`)**: Resolves Indian district boundaries via OpenStreetMap Nominatim and ingests baolis/stepwells, tanks, kunds, eris, ahars, ponds, and reservoirs via Overpass API with 25m spatial deduplication and PostGIS GiST indexing.
- **Multi-Source Physical Enrichment**:
  - **Rainfall**: NASA POWER 5-year daily `PRECTOTCORR` precipitation series.
  - **Soil & HSG**: ISRIC SoilGrids v2 `0-5cm` texture -> derived USDA Hydrologic Soil Group (`A–D`).
  - **Terrain & Catchment**: AWS Terrarium DEM tiles -> 3x3 Horn slope & D8 flow accumulation with 500m upslope depression fallback.
  - **Satellite Telemetry**: Copernicus Sentinel-2 L2A Cloud-Optimized GeoTIFF (`geotiff`) bounding-window reads via Element84 Earth Search STAC (`NDWI`, `NDVI`, `MNDWI`, surface water spread).
- **Transparent Hydrological & Cost Engine**: SCS Curve Number daily runoff, HSG infiltration recharge (`ENRICHMENT_INCOMPLETE` guard when field survey data is missing), itemized INR cost breakdown from cited CPWD/MGNREGA `UnitRate` & `PlanningAssumption` tables, and cohort percentile scoring.
- **0/1 Knapsack Budget Optimizer (`/pipeline`)**: Maximises annual groundwater recharge (`m3/yr`) subject to capital budget constraints with CSV, GeoJSON, and DPR-style PDF exports.
- **Mobile-First Community Validation (`/validate`)**: Live GPS capture, compressed photo upload with SHA-256 verification, and IndexedDB offline queue with idempotent sync.
- **Sentinel-2 MRV & Cryptographic Verification (`/monitor/[id]`, `/verify/[sha256]`)**: Before/after satellite delta monitoring and canonical SHA-256 MRV PDF certificates with QR public verification.

## Quick Start
> [!IMPORTANT]
> On Windows, avoid running `npm install` or `next start` inside a OneDrive-synced folder if OneDrive locks or corrupts native `.dll.node` binaries; place the repository in `C:\dev\jaldrishti` (or pause OneDrive sync for `node_modules`). Note that `prisma/schema.prisma` uses `engineType = "client"` with `@prisma/adapter-pg` for cross-architecture Windows x64/ARM64 compatibility.

See [docs/RUNBOOK.md](./docs/RUNBOOK.md), [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), [docs/DATA_SOURCES.md](./docs/DATA_SOURCES.md), and [docs/FORMULAS.md](./docs/FORMULAS.md).
