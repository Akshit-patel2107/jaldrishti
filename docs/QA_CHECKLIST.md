# JALDRISHTI — QA & Definition of Done Checklist

- [x] `npm.cmd run lint` exits 0 with zero errors or warnings
- [x] `npx.cmd tsc --noEmit` exits 0 (`strict: true`, `noUncheckedIndexedAccess: true`)
- [x] `npm.cmd test` passes all 7 Vitest files / 19 unit & integration tests
- [x] `npm.cmd run build` succeeds cleanly across all static/dynamic pages and API routes
- [x] `npx.cmd playwright test --reporter=list` passes all 3 E2E suites (`3 passed`, UI/responsive `390x844`, `768x1024`, `1440x900`, `@axe-core/playwright`, live DB sign-in & workflow)
- [x] Live PostgreSQL 17 + PostGIS 3.3 database migrated (`extended_features`), seeded (`7` RBAC operators, `5` UnitRates, `6` PlanningAssumptions), and populated via `npm.cmd run ingest:initial` (`87` real OSM water bodies, `16` enriched sites, `80` Sentinel-2 L2A observations, `9` scored sites, `6` DEM cascade links)
- [x] Zero fabricated/mock numbers in UI or DB; all metrics trace to DB/external API/deterministic formulas or display honest `MISSING` / `ASSUMPTION (SLIDER)` / `MODEL SIMULATION` / `DEMO OTP` labels
- [x] All external API / DB unavailability states render actionable retry/onboarding UI or timestamped cached provenance
- [x] MapLibre & Canvas cleanup verified on navigation (zero memory/RAF leaks)
