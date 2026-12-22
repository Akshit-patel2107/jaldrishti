# JALDRISHTI — QA & Definition of Done Checklist

- [x] `npm.cmd run lint` exits 0 with zero errors or warnings
- [x] `npx.cmd tsc --noEmit` exits 0 (`strict: true`, `noUncheckedIndexedAccess: true`)
- [x] `npm.cmd test` passes all 7 Vitest files / 19 unit & integration tests
- [x] `npm.cmd run build` succeeds cleanly across all static/dynamic pages and API routes
- [x] `npx.cmd playwright test --reporter=list` passes UI, responsive (`390x844`, `768x1024`, `1440x900`), zero-overflow, zero-console-error, and `@axe-core/playwright` checks (2 passed; 1 DB-dependent workflow test skipped while `.env` `DATABASE_URL` password / local Postgres is pending)
- [x] Zero fabricated/mock numbers in UI or DB; all metrics trace to DB/external API/deterministic formulas or display honest `MISSING` / `ASSUMPTION (SLIDER)` / `MODEL SIMULATION` / `DEMO OTP` labels
- [x] All external API / DB unavailability states render actionable retry/onboarding UI or timestamped cached provenance (yellow DB password banner removed from homepage; read-only Settings return 200)
- [x] MapLibre & Canvas cleanup verified on navigation (zero memory/RAF leaks)
- [ ] Live DB bootstrap (`npm.cmd run bootstrap` / `db:push` + `db:seed` + `ingest:initial`) and live DPR/MRV PDF/CSV/GeoJSON verification against a connected PostgreSQL + PostGIS instance
