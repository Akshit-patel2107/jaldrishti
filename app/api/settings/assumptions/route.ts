import { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { DEFAULT_ASSUMPTIONS } from "@/lib/hydro/baselineConfig";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { assumptionUpdateSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  const isAdmin = user?.role === UserRole.ADMIN;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ assumptions: DEFAULT_ASSUMPTIONS, isAdmin, dbConnected: false });
  }

  try {
    const assumptions = await prisma.planningAssumption.findMany({
      orderBy: { key: "asc" },
    });
    return NextResponse.json({
      assumptions: assumptions.length > 0 ? assumptions : DEFAULT_ASSUMPTIONS,
      isAdmin,
      dbConnected: true,
    });
  } catch (err) {
    console.error("[/api/settings/assumptions] GET failed:", err);
    return NextResponse.json({ assumptions: DEFAULT_ASSUMPTIONS, isAdmin, dbConnected: false });
  }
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
