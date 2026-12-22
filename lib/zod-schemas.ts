import {
  ComplaintCategory,
  ComplaintStatus,
  LifecycleStage,
  UserRole,
  ValidatorRole,
  WaterBodyStatus,
  WaterBodyType,
} from "@prisma/client";
import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  email: z.string().trim().email("Enter a valid email address").max(255),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const adminUpdateUserSchema = z.object({
  userId: z.string().min(1),
  isActive: z.boolean().optional(),
  role: z.nativeEnum(UserRole).optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export const otpRequestSchema = z.object({
  phone: z.string().trim().regex(/^\+?[0-9]{10,15}$/, "Enter a valid 10-15 digit mobile number"),
  name: z.string().trim().min(2).max(120).optional(),
});

export const otpVerifySchema = z.object({
  phone: z.string().trim().regex(/^\+?[0-9]{10,15}$/),
  code: z.string().trim().length(6),
  name: z.string().trim().min(2).max(120).optional(),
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

export const complaintCreateSchema = z.object({
  waterBodyId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(2000),
  category: z.nativeEnum(ComplaintCategory),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  gpsAccuracyM: z.number().min(0).max(5000),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export const complaintTransitionSchema = z.object({
  toStatus: z.nativeEnum(ComplaintStatus),
  note: z.string().trim().min(2).max(2000),
  assignedValidatorId: z.string().min(1).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const optimizePlanSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  districtId: z.string().min(1),
  budgetInr: z.number().min(100000).max(10_000_000_000),
  minComposite: z.number().min(0).max(100).default(0),
  objective: z.enum(["MAX_RECHARGE", "BALANCED"]).default("MAX_RECHARGE"),
  save: z.boolean().default(false),
});

export const simulateSlidersSchema = z.object({
  districtId: z.string().min(1).optional(),
  rainfallMultiplierPct: z.number().min(-50).max(60).default(0),
  desiltCostPerM3: z.number().min(50).max(1000).optional(),
  rechargeCoeffMultiplier: z.number().min(0.4).max(1.6).default(1),
  budgetInr: z.number().min(100000).max(10_000_000_000).default(5_000_000),
});

export const lifecycleUpdateSchema = z.object({
  waterBodyId: z.string().min(1),
  stage: z.nativeEnum(LifecycleStage),
  contractorName: z.string().trim().max(160).nullable().optional(),
  allocatedBudgetInr: z.number().min(0).optional(),
  spentBudgetInr: z.number().min(0).optional(),
  progressPct: z.number().int().min(0).max(100).optional(),
  milestonesJson: z.array(z.object({ title: z.string(), done: z.boolean() })).optional(),
});

export const groundwaterObsSchema = z.object({
  waterBodyId: z.string().min(1),
  wellId: z.string().trim().min(1).max(80),
  observedAt: z.string().datetime(),
  depthM: z.number().min(0).max(400),
  source: z.string().trim().min(2).max(200),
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
  phone: z.string().trim().regex(/^\+?[0-9]{10,15}$/).optional(),
  name: z.string().trim().min(2).max(120),
  password: z.string().min(10).max(128),
  role: z.nativeEnum(UserRole),
});
