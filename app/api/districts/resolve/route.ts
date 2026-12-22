import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { resolveDistrictFromNominatim } from "@/lib/external/nominatim";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { resolveDistrictSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.SCAN_AND_ENRICH);
  if (auth.error) return auth.error;

  const rl = checkRateLimit(`district-resolve:${auth.user.id}`, 30, 60 * 1000);
  if (!rl.allowed) {
    return apiError(429, "RATE_LIMITED", "District lookup rate limit exceeded");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = resolveDistrictSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid district/state", parsed.error.flatten());
  }

  const resolved = await resolveDistrictFromNominatim(parsed.data.district, parsed.data.state);
  if (!resolved.ok) {
    return apiError(502, resolved.errorCode, resolved.message, { url: resolved.url });
  }

  const d = resolved.data;
  const district = await prisma.district.upsert({
    where: { slug: d.slug },
    update: {
      centroidLat: d.centroidLat,
      centroidLng: d.centroidLng,
      osmRelationId: d.osmRelationId,
    },
    create: {
      name: d.name,
      state: d.state,
      slug: d.slug,
      centroidLat: d.centroidLat,
      centroidLng: d.centroidLng,
      osmRelationId: d.osmRelationId,
    },
  });

  if (d.multiPolygonGeoJson) {
    const geoStr = JSON.stringify(d.multiPolygonGeoJson);
    await prisma.$executeRaw`
      UPDATE "District"
      SET boundary = ST_SetSRID(ST_GeomFromGeoJSON(${geoStr}), 4326)
      WHERE id = ${district.id}
    `;
  }

  await recordAuditLog({
    userId: auth.user.id,
    action: "DISTRICT_RESOLVED",
    entityType: "District",
    entityId: district.id,
    meta: { name: district.name, state: district.state, bbox: d.bbox },
    ip: extractClientIp(req),
  });

  return NextResponse.json({
    district: {
      id: district.id,
      name: district.name,
      state: district.state,
      slug: district.slug,
      centroidLat: district.centroidLat,
      centroidLng: district.centroidLng,
      bbox: d.bbox,
      hasPolygonBoundary: Boolean(d.multiPolygonGeoJson),
    },
    provenance: resolved.provenance,
  });
}
