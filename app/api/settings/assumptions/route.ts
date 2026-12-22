import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { assumptionUpdateSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.ANY_AUTHENTICATED);
  if (auth.error) return auth.error;

  const assumptions = await prisma.planningAssumption.findMany({
    orderBy: { key: "asc" },
  });
  return NextResponse.json({ assumptions });
}

export async function PUT(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.ADMIN_ONLY);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = assumptionUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid assumption payload", parsed.error.flatten());
  }

  const data = parsed.data;
  const saved = await prisma.planningAssumption.upsert({
    where: { key: data.key },
    update: {
      valueNumeric: data.valueNumeric,
      unit: data.unit,
      sourceNote: data.sourceNote,
      effectiveFrom: new Date(data.effectiveFrom),
    },
    create: {
      key: data.key,
      valueNumeric: data.valueNumeric,
      unit: data.unit,
      sourceNote: data.sourceNote,
      effectiveFrom: new Date(data.effectiveFrom),
    },
  });

  await recordAuditLog({
    userId: auth.user.id,
    action: "PLANNING_ASSUMPTION_UPSERT",
    entityType: "PlanningAssumption",
    entityId: saved.id,
    meta: { key: saved.key, valueNumeric: saved.valueNumeric },
    ip: extractClientIp(req),
  });

  return NextResponse.json({ assumption: saved });
}
