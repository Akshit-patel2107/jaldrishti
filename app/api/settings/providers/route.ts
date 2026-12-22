import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { getExternalUserAgent } from "@/lib/external/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROVIDERS = [
  {
    id: "NOMINATIM",
    name: "OpenStreetMap Nominatim",
    probeUrl: "https://nominatim.openstreetmap.org/status.php",
  },
  {
    id: "OVERPASS",
    name: "OSM Overpass API",
    probeUrl: "https://overpass-api.de/api/status",
  },
  {
    id: "NASA_POWER",
    name: "NASA POWER Daily Precipitation",
    probeUrl:
      "https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR&community=AG&longitude=76.63&latitude=27.55&start=20240101&end=20240102&format=JSON",
  },
  {
    id: "SOILGRIDS",
    name: "ISRIC SoilGrids REST v2",
    probeUrl:
      "https://rest.isric.org/soilgrids/v2.0/properties/query?lon=76.63&lat=27.55&property=sand&depth=0-5cm&value=mean",
  },
  {
    id: "TERRARIUM",
    name: "AWS Terrain Tiles (Terrarium)",
    probeUrl: "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/5840/3440.png",
  },
  {
    id: "SENTINEL_STAC",
    name: "Element84 Earth Search STAC",
    probeUrl: "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a",
  },
] as const;

async function probeProvider(
  url: string
): Promise<{ ok: boolean; statusCode: number | null; latencyMs: number }> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { "User-Agent": getExternalUserAgent() },
      signal: controller.signal,
    });
    return { ok: res.ok, statusCode: res.status, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, statusCode: null, latencyMs: Date.now() - start };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const liveProbe = req.nextUrl.searchParams.get("probe") === "1";

  let cacheRows: Array<{
    provider: string;
    fetchedAt: Date;
    expiresAt: Date;
    statusCode: number;
    errorText: string | null;
    requestUrl: string;
  }> = [];

  if (isDatabaseConfigured()) {
    try {
      cacheRows = await prisma.externalFetchCache.findMany({
        orderBy: { fetchedAt: "desc" },
        take: 100,
        select: {
          provider: true,
          fetchedAt: true,
          expiresAt: true,
          statusCode: true,
          errorText: true,
          requestUrl: true,
        },
      });
    } catch (err) {
      console.error("[/api/settings/providers] cache query failed:", err);
    }
  }

  const latestByProvider = new Map<
    string,
    { fetchedAt: string; statusCode: number; errorText: string | null; requestUrl: string }
  >();
  for (const r of cacheRows) {
    if (!latestByProvider.has(r.provider)) {
      latestByProvider.set(r.provider, {
        fetchedAt: r.fetchedAt.toISOString(),
        statusCode: r.statusCode,
        errorText: r.errorText,
        requestUrl: r.requestUrl,
      });
    }
  }

  const statuses = await Promise.all(
    PROVIDERS.map(async (p) => {
      const live = liveProbe ? await probeProvider(p.probeUrl) : null;
      return {
        id: p.id,
        name: p.name,
        probeUrl: p.probeUrl,
        lastCache: latestByProvider.get(p.id) ?? null,
        liveProbe: live,
      };
    })
  );

  return NextResponse.json({ providers: statuses, recentCacheCount: cacheRows.length });
}
