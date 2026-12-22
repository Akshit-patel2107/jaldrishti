# JALDRISHTI — QA & Definition of Done Checklist

- [ ] `npm.cmd run lint` exits 0 with zero errors
- [ ] `npx.cmd tsc --noEmit` exits 0 (`strict: true`, `noUncheckedIndexedAccess: true`)
- [ ] `npm.cmd test` passes all Vitest unit and integration suites
- [ ] `npm.cmd run build` succeeds cleanly
- [ ] `npm.cmd run test:e2e` passes Playwright functional, accessibility (`@axe-core/playwright`), and responsive (`390x844`, `768x1024`, `1440x900`) checks
- [ ] Zero fabricated/mock numbers in UI or DB; all metrics trace to DB/external API/deterministic formulas
- [ ] All external API failures render actionable retry/error or timestamped cached provenance
- [ ] MapLibre & Canvas cleanup verified on navigation (zero memory/RAF leaks)
- [ ] Exports (`csv`, `geojson`, `pdf` DPR, and MRV certificate PDF + `/verify/[sha256]`) verified
