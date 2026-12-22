import { UserRole, ValidatorRole, WaterBodyStatus, WaterBodyType } from "@prisma/client";
import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
});

export const resolveDistrictSchema = z.object({
  district: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(120),
});

export const bboxSchema = z.object({
  south: z.number().min(6).max(38),
  west: z.number().min(68).max(98),
  north: z.number().min(6).max(38),
  east: z.number().min(68).max(98),
});

export const scanJobSchema = z
  .object({
    districtId: z.string().min(1).optional(),
    district: z.string().trim().min(2).max(120).optional(),
    state: z.string().trim().min(2).max(120).optional(),
    bbox: bboxSchema.optional(),
    maxStructures: z.number().int().min(1).max(2000).default(250),
    autoEnrichLimit: z.number().int().min(0).max(50).default(15),
  })
  .refine((v) => Boolean(v.districtId || (v.district && v.state) || v.bbox), {
    message: "Provide districtId, district + state, or bbox",
  });

export const waterBodyFilterSchema = z.object({
  districtId: z.string().optional(),
  type: z.nativeEnum(WaterBodyType).optional(),
  status: z.nativeEnum(WaterBodyStatus).optional(),
  minScore: z.coerce.number().min(0).max(100).optional(),
  maxCost: z.coerce.number().min(0).optional(),
  enrichmentComplete: z.enum(["true", "false"]).optional(),
  bbox: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
});

export const siteSurveySchema = z.object({
  siltationPct: z.number().min(0).max(95).optional(),
  encroachmentPct: z.number().min(0).max(95).optional(),
  structuralCondition: z.number().int().min(1).max(5).optional(),
  communityDependency: z.number().int().min(1).max(5).optional(),
  groundwaterDepthPreM: z.number().min(0).max(300).optional(),
  source: z.string().trim().min(2).max(255),
});

export const validationPayloadSchema = z.object({
  validatorName: z.string().trim().min(2).max(120),
  role: z.nativeEnum(ValidatorRole),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  gpsAccuracyM: z.number().min(0).max(5000),
  encroachmentFlag: z.boolean(),
  dependencyFlag: z.boolean(),
  siltationObservedPct: z.number().min(0).max(95).nullable().optional(),
  encroachmentObservedPct: z.number().min(0).max(95).nullable().optional(),
  structuralCondition: z.number().int().min(1).max(5).optional(),
  communityDependency: z.number().int().min(1).max(5).optional(),
  notes: z.string().trim().min(3).max(2000),
  submittedOfflineAt: z.string().datetime(),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export const optimizePlanSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  districtId: z.string().min(1),
  budgetInr: z.number().min(100000).max(10_000_000_000),
  minComposite: z.number().min(0).max(100).default(0),
  objective: z.enum(["MAX_RECHARGE", "BALANCED"]).default("MAX_RECHARGE"),
  save: z.boolean().default(false),
});

export const monitorRunSchema = z.object({
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  baselineSceneId: z.string().min(1).optional(),
  currentSceneId: z.string().min(1).optional(),
});

export const mrvCertificateRequestSchema = z.object({
  waterBodyId: z.string().min(1),
  monitoringRunId: z.string().min(1).optional(),
});

export const unitRateUpdateSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().min(2).max(80),
  label: z.string().trim().min(2).max(200),
  unit: z.string().trim().min(1).max(40),
  rateInr: z.number().min(0).max(100_000_000),
  state: z.string().trim().max(80).nullable().optional(),
  effectiveFrom: z.string().datetime(),
  sourceCitation: z.string().trim().min(5).max(500),
  isActive: z.boolean().default(true),
});

export const assumptionUpdateSchema = z.object({
  key: z.string().trim().min(2).max(80),
  valueNumeric: z.number().finite(),
  unit: z.string().trim().min(1).max(40),
  sourceNote: z.string().trim().min(5).max(500),
  effectiveFrom: z.string().datetime(),
});

export const createUserSchema = z.object({
  email: z.string().email().max(255),
  name: z.string().trim().min(2).max(120),
  password: z.string().min(10).max(128),
  role: z.nativeEnum(UserRole),
});
