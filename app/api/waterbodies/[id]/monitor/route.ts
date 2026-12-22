import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const fromParam = req.nextUrl.searchParams.get("from");
  const toParam = req.nextUrl.searchParams.get("to");

  const site = await prisma.waterBody.findUnique({
    where: { id: context.params.id },
    include: {
      district: { select: { id: true, name: true, state: true } },
    },
  });

  if (!site) {
    return apiError(404, "NOT_FOUND", "Water body not found");
  }

  const observations = await prisma.waterIndexObservation.findMany({
    where: {
      waterBodyId: site.id,
      ...(fromParam || toParam
        ? {
            acquiredAt: {
              ...(fromParam ? { gte: new Date(fromParam) } : {}),
              ...(toParam ? { lte: new Date(toParam) } : {}),
            },
          }
        : {}),
    },
    orderBy: { acquiredAt: "asc" },
  });

  const [monitoringRuns, certificates] = await Promise.all([
    prisma.monitoringRun.findMany({
      where: { waterBodyId: site.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.mrvCertificate.findMany({
      where: { waterBodyId: site.id },
      orderBy: { issuedAt: "desc" },
    }),
  ]);

  return NextResponse.json({
    waterBody: {
      id: site.id,
      name: site.name,
      type: site.type,
      state: site.state,
      districtName: site.district.name,
      areaM2: site.areaM2,
      status: site.status,
    },
    observations,
    monitoringRuns,
    certificates,
  });
}
