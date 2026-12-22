import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { optimizeRestorationBudget, type OptimizerCandidate } from "@/lib/hydro/optimizer";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { optimizePlanSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.OPTIMIZE_AND_PLAN);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = optimizePlanSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid optimization parameters", parsed.error.flatten());
  }

  const { districtId, budgetInr, minComposite, objective, save, name } = parsed.data;

  const district = await prisma.district.findUnique({ where: { id: districtId } });
  if (!district) {
    return apiError(404, "DISTRICT_NOT_FOUND", "District not found");
  }

  const sites = await prisma.waterBody.findMany({
    where: {
      districtId,
      status: { in: ["ENRICHED", "VALIDATED", "PLANNED"] },
    },
    include: {
      scoreSnapshots: { take: 1, orderBy: { computedAt: "desc" } },
    },
  });

  const candidates: OptimizerCandidate[] = [];
  let ineligibleCount = 0;

  for (const s of sites) {
    const snap = s.scoreSnapshots[0];
    if (!snap || snap.compositeScore < minComposite) {
      ineligibleCount += 1;
      continue;
    }
    candidates.push({
      waterBodyId: s.id,
      name: s.name,
      costInr: snap.costInr,
      rechargeM3Yr: snap.rechargeM3Yr,
      compositeScore: snap.compositeScore,
      costPerM3Inr: snap.costPerM3Inr,
    });
  }

  const result = optimizeRestorationBudget({ budgetInr, candidates });

  if (!save) {
    return NextResponse.json({
      district: { id: district.id, name: district.name, state: district.state },
      eligibleCount: candidates.length,
      ineligibleCount,
      budgetInr,
      objective,
      ...result,
    });
  }

  if (result.selected.length === 0) {
    return apiError(400, "NO_ELIGIBLE_SITES", "Cannot save empty restoration plan under given budget");
  }

  const planName = name ?? `${district.name} Restoration Portfolio (${new Date().toISOString().slice(0, 10)})`;

  const plan = await prisma.restorationPlan.create({
    data: {
      name: planName,
      districtId,
      budgetInr,
      objective,
      selectedJson: result.selected as unknown as Prisma.InputJsonValue,
      totalCostInr: result.totalCostInr,
      expectedRechargeM3Yr: result.expectedRechargeM3Yr,
      weightedCostPerM3Inr: result.weightedCostPerM3Inr,
      algorithmVersion: result.algorithmVersion,
      createdByUserId: auth.user.id,
      items: {
        create: result.selected.map((item) => ({
          waterBodyId: item.waterBodyId,
          rank: item.rank,
          costInr: item.costInr,
          rechargeM3Yr: item.rechargeM3Yr,
          score: item.compositeScore,
        })),
      },
    },
    include: { items: true },
  });

  await recordAuditLog({
    userId: auth.user.id,
    action: "RESTORATION_PLAN_SAVED",
    entityType: "RestorationPlan",
    entityId: plan.id,
    meta: {
      districtId,
      budgetInr,
      selectedCount: result.selected.length,
      expectedRechargeM3Yr: result.expectedRechargeM3Yr,
    },
    ip: extractClientIp(req),
  });

  return NextResponse.json(
    {
      plan,
      district: { id: district.id, name: district.name, state: district.state },
      eligibleCount: candidates.length,
      ineligibleCount,
      ...result,
    },
    { status: 201 }
  );
}
