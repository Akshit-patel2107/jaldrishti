# JALDRISHTI — Operations Runbook

## 1. Environment Setup
1. Copy `.env.example` to `.env` and set `DATABASE_URL`, `DIRECT_URL`, `NEXTAUTH_SECRET`, `AUTH_SECRET`, and `SEED_ADMIN_*`.
2. On Windows PowerShell where script execution policy blocks `.ps1` wrappers, invoke `npm.cmd` and `npx.cmd`.
3. Install dependencies: `npm.cmd install`
4. Generate Prisma client: `npx.cmd prisma generate`
5. Apply migrations (when running local Docker Postgres via `docker compose up -d`): `npx.cmd prisma migrate deploy`
6. Seed baseline ADMIN, `UnitRate` SOR table, and `PlanningAssumption` rows: `npm.cmd run db:seed`

## 2. Running Locally
- Development server: `npm.cmd run dev`
- Production build & start: `npm.cmd run build` then `npm.cmd run start`
- Health check: `GET /api/health` (verifies Postgres connection, `PostGIS_Version()`, and seeded tables)

## 3. Quality Gates
- Lint: `npm.cmd run lint`
- Typecheck: `npx.cmd tsc --noEmit`
- Unit & Integration Tests: `npm.cmd test`
- E2E + Accessibility + Responsive Sweep: `npm.cmd run test:e2e`
