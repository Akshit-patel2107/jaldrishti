import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { lifecycleUpdateSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ projects: [], dbConnected: false });
  }
  try {
    const projects = await prisma.projectLifecycle.findMany({
      include: {
        waterBody: {
          select: {
            id: true,
            name: true,
            type: true,
            state: true,
            district: { select: { name: true } },
            groundwaterObservations: { take: 8, orderBy: { observedAt: "desc" } },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ projects, dbConnected: true });
  } catch (err) {
    console.error("[/api/lifecycle] GET failed:", err);
    return NextResponse.json({ projects: [], dbConnected: false });
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.COMPLAINT_OFFICIAL);
  if (auth.error) return auth.error;

  const body: unknown = await req.json().catch(() => null);
  const parsed = lifecycleUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid lifecycle update", parsed.error.flatten());
  }
  const d = parsed.data;

  const project = await prisma.projectLifecycle.upsert({
    where: { waterBodyId: d.waterBodyId },
    update: {
      stage: d.stage,
      ...(d.contractorName !== undefined ? { contractorName: d.contractorName } : {}),
      ...(d.allocatedBudgetInr !== undefined ? { allocatedBudgetInr: d.allocatedBudgetInr } : {}),
      ...(d.spentBudgetInr !== undefined ? { spentBudgetInr: d.spentBudgetInr } : {}),
      ...(d.progressPct !== undefined ? { progressPct: d.progressPct } : {}),
      ...(d.milestonesJson ? { milestonesJson: d.milestonesJson as Prisma.InputJsonValue } : {}),
      ...(d.stage === "IN_PROGRESS" ? { startedAt: new Date() } : {}),
      ...(d.stage === "COMPLETED" ? { completedAt: new Date(), progressPct: 100 } : {}),
    },
    create: {
      waterBodyId: d.waterBodyId,
      stage: d.stage,
      contractorName: d.contractorName ?? null,
      allocatedBudgetInr: d.allocatedBudgetInr ?? 0,
      spentBudgetInr: d.spentBudgetInr ?? 0,
      progressPct: d.progressPct ?? 0,
      milestonesJson: (d.milestonesJson ?? [
        { title: "DPR & Community Consent", done: true },
        { title: "Desilting & Embankment Work", done: false },
        { title: "Sentinel-2 Post-Monsoon MRV", done: false },
      ]) as Prisma.InputJsonValue,
    },
  });

  await recordAuditLog({
    userId: auth.user.id,
    action: "PROJECT_LIFECYCLE_UPDATED",
    entityType: "ProjectLifecycle",
    entityId: project.id,
    meta: { stage: d.stage, progressPct: project.progressPct },
    ip: extractClientIp(req),
  });

  return NextResponse.json({ project });
}
