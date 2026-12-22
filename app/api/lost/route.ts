import { Prisma, WaterBodyStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { fetchJrcGswForSite } from "@/lib/external/jrcGsw";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ sites: [], dbConnected: false });
  }

  const districtId = req.nextUrl.searchParams.get("districtId");
  try {
    const sites = await prisma.waterBody.findMany({
      where: districtId ? { districtId } : undefined,
      include: {
        district: { select: { id: true, name: true, state: true } },
      },
      orderBy: [{ jrcHistoricalOccurrencePct: "desc" }, { areaM2: "desc" }],
      take: 80,
    });

    const mapped = sites.map((s) => {
      const lostCandidate =
        s.status === WaterBodyStatus.LOST_CANDIDATE ||
        ((s.jrcHistoricalOccurrencePct ?? 0) >= 35 && (s.lastNdwi ?? 0) < 0);
      return {
        id: s.id,
        name: s.name,
        type: s.type,
        districtName: s.district.name,
        state: s.state,
        lat: s.lat,
        lng: s.lng,
        areaM2: s.areaM2,
        status: s.status,
        jrcHistoricalOccurrencePct: s.jrcHistoricalOccurrencePct,
        jrcSeasonality: s.jrcSeasonality,
        lastNdwi: s.lastNdwi,
        lastNdvi: s.lastNdvi,
        lastWaterSpreadM2: s.lastWaterSpreadM2,
        lastSentinelSceneId: s.lastSentinelSceneId,
        lastSentinelDate: s.lastSentinelDate?.toISOString() ?? null,
        lostCandidate,
        provenanceJson: s.provenanceJson,
      };
    });

    return NextResponse.json({ sites: mapped, dbConnected: true });
  } catch (err) {
    console.error("[/api/lost] GET failed:", err);
    return NextResponse.json({ sites: [], dbConnected: false });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.SCAN_AND_ENRICH);
  if (auth.error) return auth.error;

  const body = (await req.json().catch(() => ({}))) as { waterBodyId?: string };
  if (!body.waterBodyId) {
    return apiError(400, "VALIDATION_ERROR", "waterBodyId required");
  }

  const site = await prisma.waterBody.findUnique({ where: { id: body.waterBodyId } });
  if (!site) return apiError(404, "NOT_FOUND", "WaterBody not found");

  const jrcRes = await fetchJrcGswForSite({
    lat: site.lat,
    lng: site.lng,
    areaM2: site.areaM2,
  });

  if (!jrcRes.ok) {
    return apiError(502, jrcRes.errorCode, jrcRes.message, { url: jrcRes.url });
  }

  const existingProv = (site.provenanceJson ?? {}) as Record<string, unknown>;
  const isLost = jrcRes.data.occurrencePct >= 35 && (site.lastNdwi ?? -0.1) < 0;

  const updated = await prisma.waterBody.update({
    where: { id: site.id },
    data: {
      jrcHistoricalOccurrencePct: jrcRes.data.occurrencePct,
      jrcSeasonality: jrcRes.data.seasonalityMonths,
      ...(isLost && site.status === WaterBodyStatus.ENRICHED
        ? { status: WaterBodyStatus.LOST_CANDIDATE }
        : {}),
      provenanceJson: {
        ...existingProv,
        jrcGsw: {
          ...jrcRes.provenance,
          tileId: jrcRes.data.tileId,
          sampleCount: jrcRes.data.sampleCount,
        },
      } as Prisma.InputJsonValue,
    },
  });

  return NextResponse.json({
    waterBodyId: updated.id,
    jrc: jrcRes.data,
    lostCandidate: isLost,
    provenance: jrcRes.provenance,
  });
}
