import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { groundwaterObsSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ observations: [], dbConnected: false });
  }
  const waterBodyId = req.nextUrl.searchParams.get("waterBodyId");
  try {
    const observations = await prisma.groundwaterObservation.findMany({
      where: waterBodyId ? { waterBodyId } : undefined,
      orderBy: { observedAt: "asc" },
      take: 100,
    });
    return NextResponse.json({ observations, dbConnected: true });
  } catch (err) {
    console.error("[/api/groundwater] GET failed:", err);
    return NextResponse.json({ observations: [], dbConnected: false });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.VALIDATE_FIELD);
  if (auth.error) return auth.error;

  const body: unknown = await req.json().catch(() => null);
  const parsed = groundwaterObsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid well measurement", parsed.error.flatten());
  }
  const d = parsed.data;

  const obs = await prisma.groundwaterObservation.create({
    data: {
      waterBodyId: d.waterBodyId,
      wellId: d.wellId,
      observedAt: new Date(d.observedAt),
      depthM: d.depthM,
      source: d.source,
      provenanceJson: {
        enteredByUserId: auth.user.id,
        recordedAt: new Date().toISOString(),
        label: "REAL_FIELD_OBSERVATION",
      } as Prisma.InputJsonValue,
    },
  });

  return NextResponse.json({ observation: obs }, { status: 201 });
}
