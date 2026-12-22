-- Enable PostGIS extension in extensions schema (also compatible with standard PostGIS)
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

-- Enums
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'GOVT_PLANNER', 'CSR_FUNDER', 'FIELD_VALIDATOR', 'VIEWER');
CREATE TYPE "WaterBodySource" AS ENUM ('OSM', 'GEOJSON_UPLOAD', 'MANUAL_SURVEY');
CREATE TYPE "WaterBodyType" AS ENUM ('BAOLI', 'TANK', 'KUND', 'ERI', 'AHAR', 'POND', 'RESERVOIR', 'OTHER');
CREATE TYPE "WaterBodyStatus" AS ENUM ('DETECTED', 'ENRICHED', 'VALIDATED', 'PLANNED', 'RESTORED', 'MONITORING');
CREATE TYPE "MeasurementKind" AS ENUM ('GROUNDWATER_DEPTH', 'SILTATION_SURVEY', 'ENCROACHMENT_SURVEY', 'STRUCTURAL_ASSESSMENT', 'COMMUNITY_VALIDATION');
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'PARTIAL');
CREATE TYPE "ValidatorRole" AS ENUM ('PANCHAYAT', 'NGO', 'SHG', 'GOVT', 'CITIZEN');

-- Tables
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'VIEWER',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

CREATE TABLE "District" (
    "id" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "boundary" extensions.geometry(MultiPolygon, 4326),
    "centroidLat" DOUBLE PRECISION NOT NULL,
    "centroidLng" DOUBLE PRECISION NOT NULL,
    "osmRelationId" BIGINT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "District_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "District_slug_key" ON "District"("slug");
CREATE INDEX "District_boundary_gist" ON "District" USING GIST ("boundary");

CREATE TABLE "WaterBody" (
    "id" TEXT NOT NULL,
    "osmId" TEXT,
    "source" "WaterBodySource" NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "localName" TEXT,
    "type" "WaterBodyType" NOT NULL,
    "state" TEXT NOT NULL,
    "districtId" TEXT NOT NULL,
    "block" TEXT,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "geometry" extensions.geometry(Geometry, 4326),
    "areaM2" DOUBLE PRECISION NOT NULL,
    "catchmentAreaM2" DOUBLE PRECISION,
    "elevationM" DOUBLE PRECISION,
    "slopePct" DOUBLE PRECISION,
    "soilSandPct" DOUBLE PRECISION,
    "soilSiltPct" DOUBLE PRECISION,
    "soilClayPct" DOUBLE PRECISION,
    "soilHsg" TEXT,
    "soilTextureClass" TEXT,
    "rainfallMmYr" DOUBLE PRECISION,
    "rainfallPeriodStart" TIMESTAMPTZ(6),
    "rainfallPeriodEnd" TIMESTAMPTZ(6),
    "groundwaterDepthPreM" DOUBLE PRECISION,
    "encroachmentPct" DOUBLE PRECISION,
    "siltationPct" DOUBLE PRECISION,
    "structuralCondition" INTEGER,
    "communityDependency" INTEGER,
    "status" "WaterBodyStatus" NOT NULL DEFAULT 'DETECTED',
    "lastSentinelSceneId" TEXT,
    "lastSentinelDate" TIMESTAMPTZ(6),
    "lastNdwi" DOUBLE PRECISION,
    "lastNdvi" DOUBLE PRECISION,
    "lastWaterSpreadM2" DOUBLE PRECISION,
    "provenanceJson" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "WaterBody_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WaterBody_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "WaterBody_osmId_key" ON "WaterBody"("osmId");
CREATE INDEX "WaterBody_districtId_status_type_idx" ON "WaterBody"("districtId", "status", "type");
CREATE INDEX "WaterBody_status_idx" ON "WaterBody"("status");
CREATE INDEX "WaterBody_type_idx" ON "WaterBody"("type");
CREATE INDEX "WaterBody_geometry_gist" ON "WaterBody" USING GIST ("geometry");

CREATE TABLE "SiteMeasurement" (
    "id" TEXT NOT NULL,
    "waterBodyId" TEXT NOT NULL,
    "kind" "MeasurementKind" NOT NULL,
    "valueJson" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "measuredAt" TIMESTAMPTZ(6) NOT NULL,
    "enteredByUserId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SiteMeasurement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SiteMeasurement_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SiteMeasurement_enteredByUserId_fkey" FOREIGN KEY ("enteredByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "SiteMeasurement_waterBodyId_kind_measuredAt_idx" ON "SiteMeasurement"("waterBodyId", "kind", "measuredAt" DESC);

CREATE TABLE "ExternalFetchCache" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "requestUrl" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "fetchedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "errorText" TEXT,
    CONSTRAINT "ExternalFetchCache_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ExternalFetchCache_requestKey_key" ON "ExternalFetchCache"("requestKey");
CREATE INDEX "ExternalFetchCache_provider_expiresAt_idx" ON "ExternalFetchCache"("provider", "expiresAt");

CREATE TABLE "DetectionJob" (
    "id" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "scopeJson" JSONB NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "stage" TEXT NOT NULL DEFAULT 'QUEUED',
    "progressJson" JSONB NOT NULL,
    "statsJson" JSONB,
    "errorText" TEXT,
    "startedAt" TIMESTAMPTZ(6),
    "finishedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DetectionJob_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DetectionJob_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "DetectionJob_status_createdAt_idx" ON "DetectionJob"("status", "createdAt" DESC);

CREATE TABLE "WaterIndexObservation" (
    "id" TEXT NOT NULL,
    "waterBodyId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'SENTINEL_2_L2A',
    "sceneId" TEXT NOT NULL,
    "acquiredAt" TIMESTAMPTZ(6) NOT NULL,
    "cloudCoverPct" DOUBLE PRECISION NOT NULL,
    "ndwiMean" DOUBLE PRECISION NOT NULL,
    "ndviMean" DOUBLE PRECISION NOT NULL,
    "mndwiMean" DOUBLE PRECISION,
    "waterSpreadM2" DOUBLE PRECISION NOT NULL,
    "sampleCount" INTEGER NOT NULL,
    "processingVersion" TEXT NOT NULL,
    "assetsJson" JSONB NOT NULL,
    "provenanceJson" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WaterIndexObservation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WaterIndexObservation_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "WaterIndexObservation_waterBodyId_sceneId_key" ON "WaterIndexObservation"("waterBodyId", "sceneId");
CREATE INDEX "WaterIndexObservation_waterBodyId_acquiredAt_idx" ON "WaterIndexObservation"("waterBodyId", "acquiredAt" DESC);

CREATE TABLE "UnitRate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "rateInr" DOUBLE PRECISION NOT NULL,
    "state" TEXT,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "sourceCitation" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedByUserId" TEXT,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "UnitRate_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "UnitRate_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "UnitRate_code_state_isActive_idx" ON "UnitRate"("code", "state", "isActive");

CREATE TABLE "PlanningAssumption" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "valueNumeric" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "sourceNote" TEXT NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(6) NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "PlanningAssumption_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlanningAssumption_key_key" ON "PlanningAssumption"("key");

CREATE TABLE "ScoreSnapshot" (
    "id" TEXT NOT NULL,
    "waterBodyId" TEXT NOT NULL,
    "rechargeM3Yr" DOUBLE PRECISION NOT NULL,
    "costInr" DOUBLE PRECISION NOT NULL,
    "costPerM3Inr" DOUBLE PRECISION NOT NULL,
    "rechargePotentialScore" DOUBLE PRECISION NOT NULL,
    "costEfficiencyScore" DOUBLE PRECISION NOT NULL,
    "feasibilityScore" DOUBLE PRECISION NOT NULL,
    "communityScore" DOUBLE PRECISION NOT NULL,
    "encroachmentRiskScore" DOUBLE PRECISION NOT NULL,
    "compositeScore" DOUBLE PRECISION NOT NULL,
    "rankInDistrict" INTEGER NOT NULL,
    "explanationJson" JSONB NOT NULL,
    "formulaVersion" TEXT NOT NULL,
    "inputsHash" TEXT NOT NULL,
    "computedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScoreSnapshot_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ScoreSnapshot_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ScoreSnapshot_waterBodyId_computedAt_idx" ON "ScoreSnapshot"("waterBodyId", "computedAt" DESC);
CREATE INDEX "ScoreSnapshot_compositeScore_idx" ON "ScoreSnapshot"("compositeScore" DESC);

CREATE TABLE "CommunityValidation" (
    "id" TEXT NOT NULL,
    "waterBodyId" TEXT NOT NULL,
    "validatorUserId" TEXT NOT NULL,
    "validatorName" TEXT NOT NULL,
    "role" "ValidatorRole" NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "gpsAccuracyM" DOUBLE PRECISION NOT NULL,
    "photoPath" TEXT NOT NULL,
    "photoSha256" TEXT NOT NULL,
    "encroachmentFlag" BOOLEAN NOT NULL,
    "dependencyFlag" BOOLEAN NOT NULL,
    "siltationObservedPct" DOUBLE PRECISION,
    "notes" TEXT NOT NULL,
    "submittedOfflineAt" TIMESTAMPTZ(6) NOT NULL,
    "syncedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityValidation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CommunityValidation_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CommunityValidation_validatorUserId_fkey" FOREIGN KEY ("validatorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CommunityValidation_idempotencyKey_key" ON "CommunityValidation"("idempotencyKey");
CREATE INDEX "CommunityValidation_waterBodyId_createdAt_idx" ON "CommunityValidation"("waterBodyId", "createdAt" DESC);

CREATE TABLE "RestorationPlan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "districtId" TEXT NOT NULL,
    "budgetInr" DOUBLE PRECISION NOT NULL,
    "objective" TEXT NOT NULL,
    "selectedJson" JSONB NOT NULL,
    "totalCostInr" DOUBLE PRECISION NOT NULL,
    "expectedRechargeM3Yr" DOUBLE PRECISION NOT NULL,
    "weightedCostPerM3Inr" DOUBLE PRECISION NOT NULL,
    "algorithmVersion" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RestorationPlan_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RestorationPlan_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RestorationPlan_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "RestorationPlan_districtId_createdAt_idx" ON "RestorationPlan"("districtId", "createdAt" DESC);

CREATE TABLE "PlanItem" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "waterBodyId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "costInr" DOUBLE PRECISION NOT NULL,
    "rechargeM3Yr" DOUBLE PRECISION NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    CONSTRAINT "PlanItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlanItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "RestorationPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PlanItem_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PlanItem_planId_waterBodyId_key" ON "PlanItem"("planId", "waterBodyId");

CREATE TABLE "MonitoringRun" (
    "id" TEXT NOT NULL,
    "waterBodyId" TEXT NOT NULL,
    "dateFrom" TIMESTAMPTZ(6) NOT NULL,
    "dateTo" TIMESTAMPTZ(6) NOT NULL,
    "baselineSceneId" TEXT NOT NULL,
    "currentSceneId" TEXT NOT NULL,
    "deltaNdwi" DOUBLE PRECISION NOT NULL,
    "deltaNdvi" DOUBLE PRECISION NOT NULL,
    "deltaWaterSpreadM2" DOUBLE PRECISION NOT NULL,
    "estimatedRechargeDeltaM3Yr" DOUBLE PRECISION NOT NULL,
    "alertsJson" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "provenanceJson" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MonitoringRun_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MonitoringRun_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "MonitoringRun_waterBodyId_createdAt_idx" ON "MonitoringRun"("waterBodyId", "createdAt" DESC);

CREATE TABLE "MrvCertificate" (
    "id" TEXT NOT NULL,
    "waterBodyId" TEXT NOT NULL,
    "monitoringRunId" TEXT,
    "certificateNo" TEXT NOT NULL,
    "canonicalPayloadJson" JSONB NOT NULL,
    "sha256" TEXT NOT NULL,
    "issuedByUserId" TEXT NOT NULL,
    "issuedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pdfPath" TEXT NOT NULL,
    "verificationUrl" TEXT NOT NULL,
    CONSTRAINT "MrvCertificate_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MrvCertificate_waterBodyId_fkey" FOREIGN KEY ("waterBodyId") REFERENCES "WaterBody"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MrvCertificate_monitoringRunId_fkey" FOREIGN KEY ("monitoringRunId") REFERENCES "MonitoringRun"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MrvCertificate_issuedByUserId_fkey" FOREIGN KEY ("issuedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MrvCertificate_certificateNo_key" ON "MrvCertificate"("certificateNo");
CREATE UNIQUE INDEX "MrvCertificate_sha256_key" ON "MrvCertificate"("sha256");
CREATE INDEX "MrvCertificate_waterBodyId_issuedAt_idx" ON "MrvCertificate"("waterBodyId", "issuedAt" DESC);

CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "metaJson" JSONB NOT NULL,
    "ip" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx" ON "AuditLog"("entityType", "entityId", "createdAt" DESC);

CREATE TABLE "Job" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "runAfter" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMPTZ(6),
    "errorText" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Job_status_runAfter_idx" ON "Job"("status", "runAfter");
