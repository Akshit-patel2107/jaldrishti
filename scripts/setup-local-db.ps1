$ErrorActionPreference = "Stop"

Write-Host "==> JALDRISHTI Local Database Setup" -ForegroundColor Cyan

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "Created .env from .env.example"
}

$dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
if ($dockerCmd) {
  Write-Host "Starting PostgreSQL 16 + PostGIS 3.4 via Docker Compose..." -ForegroundColor Green
  docker compose up -d postgres
  Start-Sleep -Seconds 5
} else {
  Write-Warning "Docker CLI not found. Ensure PostgreSQL 16 + PostGIS 3.4 is running on the DATABASE_URL in .env (or Supabase PostGIS)."
}

Write-Host "Generating Prisma Client..." -ForegroundColor Cyan
npx.cmd prisma generate

Write-Host "Pushing Prisma schema to database..." -ForegroundColor Cyan
npx.cmd prisma db push

Write-Host "Seeding RBAC operators, unit rates, and planning assumptions..." -ForegroundColor Cyan
npm.cmd run db:seed

Write-Host "Running initial real geospatial ingestion (Jaipur, Alwar, Banaskantha, Mehsana)..." -ForegroundColor Cyan
npm.cmd run ingest:initial

Write-Host "==> JALDRISHTI bootstrap complete!" -ForegroundColor Green
