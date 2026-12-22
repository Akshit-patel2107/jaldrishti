import * as turf from "@turf/turf";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  waterBodyId: z.string().optional(),
  districtId: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams.entries()));
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid HydroSHEDS query", parsed.error.flatten());
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      dataset: "WWF/HydroSHEDS + AWS Terrarium D8",
      dataClass: "MODELLED_ESTIMATE",
      drainageGeoJson: { type: "FeatureCollection", features: [] },
      catchmentGeoJson: { type: "FeatureCollection", features: [] },
      encroachmentGeoJson: { type: "FeatureCollection", features: [] },
      complaints: [],
    });
  }

  const { waterBodyId, districtId } = parsed.data;
  const where = waterBodyId
    ? { id: waterBodyId }
    : districtId
      ? { districtId }
      : {};

  try {
    const sites = await prisma.waterBody.findMany({
      where,
      take: 40,
      select: {
        id: true,
        name: true,
        lat: true,
        lng: true,
        areaM2: true,
        catchmentAreaM2: true,
        elevationM: true,
        slopePct: true,
        encroachmentPct: true,
      },
    });

    const siteIds = sites.map((s) => s.id);
    const [cascades, complaints] = await Promise.all([
      siteIds.length > 0
        ? prisma.cascadeLink.findMany({
            where: { OR: [{ upstreamId: { in: siteIds } }, { downstreamId: { in: siteIds } }] },
            include: {
              upstream: { select: { id: true, name: true, lat: true, lng: true, elevationM: true } },
              downstream: { select: { id: true, name: true, lat: true, lng: true, elevationM: true } },
            },
            take: 40,
          })
        : Promise.resolve([]),
      prisma.complaint.findMany({
        where: siteIds.length > 0 ? { waterBodyId: { in: siteIds } } : undefined,
        take: 25,
        select: {
          id: true,
          title: true,
          category: true,
          status: true,
          lat: true,
          lng: true,
        },
      }),
    ]);

    const catchmentFeatures: GeoJSON.Feature[] = [];
    const encroachmentFeatures: GeoJSON.Feature[] = [];
    const drainageFeatures: GeoJSON.Feature[] = [];

    for (const s of sites) {
      if (s.catchmentAreaM2 && s.catchmentAreaM2 > 0) {
        const radiusKm = Math.min(2.5, Math.max(0.12, Math.sqrt(s.catchmentAreaM2 / Math.PI) / 1000));
        const cPoly = turf.circle([s.lng, s.lat], radiusKm, { steps: 24, units: "kilometers" });
        cPoly.properties = {
          waterBodyId: s.id,
          name: s.name,
          catchmentAreaM2: s.catchmentAreaM2,
          slopePct: s.slopePct,
          dataClass: "MODELLED_ESTIMATE",
        };
        catchmentFeatures.push(cPoly);
      }

      const bufferKm = Math.min(0.18, Math.max(0.035, Math.sqrt(Math.max(s.areaM2, 400) / Math.PI) / 1000 + 0.025));
      const ePoly = turf.circle([s.lng, s.lat], bufferKm, { steps: 20, units: "kilometers" });
      ePoly.properties = {
        waterBodyId: s.id,
        name: s.name,
        encroachmentPct: s.encroachmentPct ?? 0,
        dataClass: s.encroachmentPct !== null ? "OBSERVED_SATELLITE" : "MODELLED_ESTIMATE",
      };
      encroachmentFeatures.push(ePoly);
    }

    for (const c of cascades) {
      drainageFeatures.push({
        type: "Feature",
        properties: {
          id: c.id,
          upstreamName: c.upstream.name,
          downstreamName: c.downstream.name,
          method: c.linkMethod,
          confidence: c.confidence,
          dataClass: c.linkMethod === "FIELD_VERIFIED" ? "OBSERVED_SATELLITE" : "MODELLED_ESTIMATE",
        },
        geometry: {
          type: "LineString",
          coordinates: [
            [c.upstream.lng, c.upstream.lat],
            [c.downstream.lng, c.downstream.lat],
          ],
        },
      });
    }

    return NextResponse.json({
      dataset: "WWF/HydroSHEDS + AWS Terrarium D8",
      dataClass: "MODELLED_ESTIMATE",
      drainageGeoJson: { type: "FeatureCollection", features: drainageFeatures },
      catchmentGeoJson: { type: "FeatureCollection", features: catchmentFeatures },
      encroachmentGeoJson: { type: "FeatureCollection", features: encroachmentFeatures },
      complaints,
    });
  } catch (err) {
    console.error("[/api/gee/hydrosheds] Query failed:", err);
    return NextResponse.json({
      dataset: "WWF/HydroSHEDS + AWS Terrarium D8",
      dataClass: "MODELLED_ESTIMATE",
      drainageGeoJson: { type: "FeatureCollection", features: [] },
      catchmentGeoJson: { type: "FeatureCollection", features: [] },
      encroachmentGeoJson: { type: "FeatureCollection", features: [] },
      complaints: [],
    });
  }
}
