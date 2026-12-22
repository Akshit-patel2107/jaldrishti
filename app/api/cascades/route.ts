import { CascadeLinkMethod, Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { deriveDemCascadeLinks } from "@/lib/geo/cascade";
import { ROLE_CAPABILITIES } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ links: [], dbConnected: false });
  }

  const districtId = req.nextUrl.searchParams.get("districtId");
  try {
    const links = await prisma.cascadeLink.findMany({
      where: districtId
        ? { upstream: { districtId } }
        : undefined,
      include: {
        upstream: {
          select: {
            id: true,
            name: true,
            type: true,
            lat: true,
            lng: true,
            elevationM: true,
            areaM2: true,
            district: { select: { name: true } },
            scoreSnapshots: { take: 1, orderBy: { computedAt: "desc" } },
          },
        },
        downstream: {
          select: {
            id: true,
            name: true,
            type: true,
            lat: true,
            lng: true,
            elevationM: true,
            areaM2: true,
            communityDependency: true,
            scoreSnapshots: { take: 1, orderBy: { computedAt: "desc" } },
          },
        },
      },
      orderBy: { confidence: "desc" },
    });

    return NextResponse.json({ links, dbConnected: true });
  } catch (err) {
    console.error("[/api/cascades] GET failed:", err);
    return NextResponse.json({ links: [], dbConnected: false });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.SCAN_AND_ENRICH);
  if (auth.error) return auth.error;

  const body = (await req.json().catch(() => ({}))) as { districtId?: string };

  const sites = await prisma.waterBody.findMany({
    where: body.districtId ? { districtId: body.districtId } : undefined,
    include: {
      scoreSnapshots: { take: 1, orderBy: { computedAt: "desc" } },
    },
  });

  const derived = deriveDemCascadeLinks(
    sites.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      lat: s.lat,
      lng: s.lng,
      elevationM: s.elevationM,
      areaM2: s.areaM2,
      rechargeM3Yr: s.scoreSnapshots[0]?.rechargeM3Yr ?? null,
      communityDependency: s.communityDependency,
    }))
  );

  let createdCount = 0;
  for (const edge of derived) {
    await prisma.cascadeLink.upsert({
      where: {
        upstreamId_downstreamId: {
          upstreamId: edge.upstreamId,
          downstreamId: edge.downstreamId,
        },
      },
      update: {
        confidence: edge.confidence,
        downstreamBenefitJson: {
          distanceKm: edge.distanceKm,
          elevationDropM: edge.elevationDropM,
          estimatedOverflowCaptureM3Yr: edge.estimatedOverflowCaptureM3Yr,
          floodBufferScore: edge.floodBufferScore,
        } as Prisma.InputJsonValue,
      },
      create: {
        upstreamId: edge.upstreamId,
        downstreamId: edge.downstreamId,
        linkMethod: CascadeLinkMethod.DEM_DERIVED,
        confidence: edge.confidence,
        downstreamBenefitJson: {
          distanceKm: edge.distanceKm,
          elevationDropM: edge.elevationDropM,
          estimatedOverflowCaptureM3Yr: edge.estimatedOverflowCaptureM3Yr,
          floodBufferScore: edge.floodBufferScore,
        } as Prisma.InputJsonValue,
      },
    });
    createdCount += 1;
  }

  return NextResponse.json({ derivedCount: createdCount, edges: derived });
}
