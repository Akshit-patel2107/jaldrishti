import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { fetchJrcGswForSite } from "@/lib/external/jrcGsw";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  waterBodyId: z.string().optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  areaM2: z.coerce.number().min(0).default(10000),
});

export async function GET(req: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams.entries()));
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid GSW query parameters", parsed.error.flatten());
  }

  const hasGeeKey = Boolean(process.env.GEE_SERVICE_ACCOUNT_KEY?.trim());
  const providerMode = hasGeeKey ? "GEE_PROXY" : "OPEN_JRC_STAC_COG";

  const { waterBodyId, lat, lng, areaM2 } = parsed.data;
  let targetLat = lat;
  let targetLng = lng;
  let targetArea = areaM2;
  let storedOcc: number | null = null;
  let storedSeason: number | null = null;

  if (waterBodyId && isDatabaseConfigured()) {
    const wb = await prisma.waterBody.findUnique({
      where: { id: waterBodyId },
      select: {
        lat: true,
        lng: true,
        areaM2: true,
        jrcHistoricalOccurrencePct: true,
        jrcSeasonality: true,
      },
    });
    if (wb) {
      targetLat = wb.lat;
      targetLng = wb.lng;
      targetArea = wb.areaM2;
      storedOcc = wb.jrcHistoricalOccurrencePct;
      storedSeason = wb.jrcSeasonality;
    }
  }

  if (storedOcc !== null) {
    const transitionClass =
      storedOcc >= 60
        ? "Permanent / High Persistence"
        : storedOcc >= 25
          ? "Seasonal Monsoon Tank"
          : "Ephemeral / Lost Candidate";
    return NextResponse.json({
      dataset: "JRC/GSW1_4/GlobalSurfaceWater",
      providerMode,
      dataClass: "OBSERVED_SATELLITE",
      occurrencePct: storedOcc,
      seasonalityMonths: storedSeason,
      transitionClass,
      source: "Microsoft Planetary Computer JRC GSW COG + PostGIS Record",
    });
  }

  if (targetLat !== undefined && targetLng !== undefined) {
    const jrc = await fetchJrcGswForSite({
      lat: targetLat,
      lng: targetLng,
      areaM2: targetArea,
    });
    if (jrc.ok) {
      return NextResponse.json({
        dataset: "JRC/GSW1_4/GlobalSurfaceWater",
        providerMode,
        dataClass: "OBSERVED_SATELLITE",
        occurrencePct: jrc.data.occurrencePct,
        seasonalityMonths: jrc.data.seasonalityMonths,
        transitionClass:
          jrc.data.occurrencePct < 25
            ? "Lost / Ephemeral Persistence"
            : jrc.data.occurrencePct >= 60
              ? "Permanent / High Persistence"
              : "Seasonal Monsoon Persistence",
        source: jrc.provenance.url,
        fetchedAt: jrc.provenance.fetchedAt,
      });
    }
  }

  return NextResponse.json({
    dataset: "JRC/GSW1_4/GlobalSurfaceWater",
    providerMode,
    dataClass: "MODELLED_ESTIMATE",
    occurrencePct: null,
    seasonalityMonths: null,
    transitionClass: "Awaiting live COG window extraction or GEE service account",
    source: hasGeeKey ? "Google Earth Engine" : "Planetary Computer Open COG",
  });
}
