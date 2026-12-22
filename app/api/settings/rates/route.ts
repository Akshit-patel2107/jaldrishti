import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { unitRateUpdateSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.ANY_AUTHENTICATED);
  if (auth.error) return auth.error;

  const rates = await prisma.unitRate.findMany({
    orderBy: [{ code: "asc" }, { state: "asc" }, { effectiveFrom: "desc" }],
  });
  return NextResponse.json({ rates });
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

  const parsed = unitRateUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid unit rate payload", parsed.error.flatten());
  }

  const data = parsed.data;
  const effectiveFrom = new Date(data.effectiveFrom);

  const saved = data.id
    ? await prisma.unitRate.update({
        where: { id: data.id },
        data: {
          label: data.label,
          unit: data.unit,
          rateInr: data.rateInr,
          state: data.state ?? null,
          effectiveFrom,
          sourceCitation: data.sourceCitation,
          isActive: data.isActive,
          updatedByUserId: auth.user.id,
        },
      })
    : await prisma.unitRate.create({
        data: {
          code: data.code,
          label: data.label,
          unit: data.unit,
          rateInr: data.rateInr,
          state: data.state ?? null,
          effectiveFrom,
          sourceCitation: data.sourceCitation,
          isActive: data.isActive,
          updatedByUserId: auth.user.id,
        },
      });

  await recordAuditLog({
    userId: auth.user.id,
    action: "UNIT_RATE_UPSERT",
    entityType: "UnitRate",
    entityId: saved.id,
    meta: { code: saved.code, rateInr: saved.rateInr, state: saved.state },
    ip: extractClientIp(req),
  });

  return NextResponse.json({ rate: saved });
}
