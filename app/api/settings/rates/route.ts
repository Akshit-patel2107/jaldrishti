import { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { DEFAULT_UNIT_RATES } from "@/lib/hydro/baselineConfig";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { unitRateUpdateSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  const isAdmin = user?.role === UserRole.ADMIN;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ rates: DEFAULT_UNIT_RATES, isAdmin, dbConnected: false });
  }

  try {
    const rates = await prisma.unitRate.findMany({
      orderBy: [{ code: "asc" }, { state: "asc" }, { effectiveFrom: "desc" }],
    });
    return NextResponse.json({
      rates: rates.length > 0 ? rates : DEFAULT_UNIT_RATES,
      isAdmin,
      dbConnected: true,
    });
  } catch (err) {
    console.error("[/api/settings/rates] GET failed:", err);
    return NextResponse.json({ rates: DEFAULT_UNIT_RATES, isAdmin, dbConnected: false });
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

  const parsed = unitRateUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid unit rate payload", parsed.error.flatten());
  }

  const data = parsed.data;
  const effectiveFrom = new Date(data.effectiveFrom);

  const saved =
    data.id && !data.id.startsWith("baseline-")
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
