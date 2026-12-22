-- Extended enums on existing types
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'OFFICIAL';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'CITIZEN';

ALTER TYPE "WaterBodySource" ADD VALUE IF NOT EXISTS 'COMMUNITY_REPORT';

ALTER TYPE "WaterBodyStatus" ADD VALUE IF NOT EXISTS 'VERIFIED';
ALTER TYPE "WaterBodyStatus" ADD VALUE IF NOT EXISTS 'LOST_CANDIDATE';
ALTER TYPE "WaterBodyStatus" ADD VALUE IF NOT EXISTS 'RESTORING';

-- New enums
CREATE TYPE "ComplaintCategory" AS ENUM ('ENCROACHMENT', 'DUMPING', 'SILTATION', 'DRYING', 'STRUCTURE_DAMAGE', 'OTHER');
CREATE TYPE "ComplaintStatus" AS ENUM ('SUBMITTED', 'VERIFIED', 'ASSIGNED', 'PROOF_UPLOADED', 'RESOLVED', 'REOPENED');
CREATE TYPE "CascadeLinkMethod" AS ENUM ('DEM_DERIVED', 'CURATED', 'FIELD_VERIFIED');
CREATE TYPE "LifecycleStage" AS ENUM ('IDENTIFIED', 'APPROVED', 'FUNDED', 'ASSIGNED_WORK', 'IN_PROGRESS', 'COMPLETED', 'MAINTENANCE');

-- Extend User table
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "createdByAdminId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "User_phone_key" ON "User"("phone");

-- Extend WaterBody table
ALTER TABLE "WaterBody"
  ADD COLUMN IF NOT EXISTS "wardVillage" TEXT,
  ADD COLUMN IF NOT EXISTS "jrcHistoricalOccurrencePct" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "jrcSeasonality" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "lastMndwi" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "confidenceJson" JSONB;

-- OtpCode table (Demo OTP verification & audit)
CREATE TABLE IF NOT EXISTS "OtpCode" (
  "id" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ(6) NOT NULL,
  "usedAt" TIMESTAMPTZ(6),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "isDemo" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OtpCode_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "OtpCode_phone_createdAt_idx" ON "OtpCode"("phone", "createdAt" DESC);

-- Complaint table
CREATE TABLE IF NOT EXISTS "Complaint" (
  "id" TEXT NOT NULL,
  "waterBodyId" TEXT,
  "citizenId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" "ComplaintCategory" NOT NULL,
  "photoPath" TEXT NOT NULL,
  "photoSha256" TEXT NOT NULL,
  "lat" DOUBLE PRECISION NOT NULL,
  "lng" DOUBLE PRECISION NOT NULL,
  "gpsAccuracyM" DOUBLE PRECISION NOT NULL,
  "status" "ComplaintStatus" NOT NULL DEFAULT 'SUBMITTED',
  "assignedValidatorId" TEXT,
  "officialNote" TEXT,
  "resolutionNote" TEXT,
  "reopenReason" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "Complaint_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Complaint_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Complaint_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Complaint_assignedValidatorId_fkey" FOREIGN KEY ("assignedValidatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Complaint_idempotencyKey_key" ON "Complaint"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "Complaint_status_createdAt_idx" ON "Complaint"("status", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Complaint_citizenId_idx" ON "Complaint"("citizenId");
CREATE INDEX IF NOT EXISTS "Complaint_assignedValidatorId_idx" ON "Complaint"("assignedValidatorId");

-- ComplaintEvent table
CREATE TABLE IF NOT EXISTS "ComplaintEvent" (
  "id" TEXT NOT NULL,
  "complaintId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorRole" "UserRole" NOT NULL,
  "fromStatus" "ComplaintStatus",
  "toStatus" "ComplaintStatus" NOT NULL,
  "note" TEXT NOT NULL,
  "photoPath" TEXT,
  "lat" DOUBLE PRECISION,
  "lng" DOUBLE PRECISION,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ComplaintEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ComplaintEvent_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ComplaintEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ComplaintEvent_complaintId_createdAt_idx" ON "ComplaintEvent"("complaintId", "createdAt" ASC);

-- CascadeLink table
CREATE TABLE IF NOT EXISTS "CascadeLink" (
  "id" TEXT NOT NULL,
  "upstreamId" TEXT NOT NULL,
  "downstreamId" TEXT NOT NULL,
  "linkMethod" "CascadeLinkMethod" NOT NULL,
  "confidence" DOUBLE PRECISION NOT NULL,
  "downstreamBenefitJson" JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CascadeLink_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CascadeLink_upstreamId_fkey" FOREIGN KEY ("upstreamId") REFERENCES "WaterBody"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CascadeLink_downstreamId_fkey" FOREIGN KEY ("downstreamId") REFERENCES "WaterBody"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CascadeLink_upstreamId_downstreamId_key" ON "CascadeLink"("upstreamId", "downstreamId");
CREATE INDEX IF NOT EXISTS "CascadeLink_upstreamId_idx" ON "CascadeLink"("upstreamId");
CREATE INDEX IF NOT EXISTS "CascadeLink_downstreamId_idx" ON "CascadeLink"("downstreamId");

-- ProjectLifecycle table
CREATE TABLE IF NOT EXISTS "ProjectLifecycle" (
  "id" TEXT NOT NULL,
  "waterBodyId" TEXT NOT NULL,
  "stage" "LifecycleStage" NOT NULL DEFAULT 'IDENTIFIED',
  "contractorName" TEXT,
  "allocatedBudgetInr" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "spentBudgetInr" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "milestonesJson" JSONB NOT NULL,
  "progressPct" INTEGER NOT NULL DEFAULT 0,
  "startedAt" TIMESTAMPTZ(6),
  "completedAt" TIMESTAMPTZ(6),
  "maintenanceDueAt" TIMESTAMPTZ(6),
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "ProjectLifecycle_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProjectLifecycle_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProjectLifecycle_waterBodyId_key" ON "ProjectLifecycle"("waterBodyId");

-- GroundwaterObservation table
CREATE TABLE IF NOT EXISTS "GroundwaterObservation" (
  "id" TEXT NOT NULL,
  "waterBodyId" TEXT NOT NULL,
  "wellId" TEXT NOT NULL,
  "observedAt" TIMESTAMPTZ(6) NOT NULL,
  "depthM" DOUBLE PRECISION NOT NULL,
  "source" TEXT NOT NULL,
  "provenanceJson" JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GroundwaterObservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GroundwaterObservation_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "GroundwaterObservation_waterBodyId_observedAt_idx" ON "GroundwaterObservation"("waterBodyId", "observedAt" DESC);

-- Enable RLS on all newly added public tables (matches Supabase security lockdown)
ALTER TABLE "OtpCode" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Complaint" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ComplaintEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CascadeLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProjectLifecycle" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GroundwaterObservation" ENABLE ROW LEVEL SECURITY;
