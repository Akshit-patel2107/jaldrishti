import fs from "node:fs/promises";
import path from "node:path";
import * as turf from "@turf/turf";
import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";

export const runtime = "nodejs";

const THUMB_CACHE_DIR = path.resolve(process.cwd(), "./storage/thumbnails");

export async function GET(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const id = context.params.id;
  if (!id || id.length > 64 || /[^a-zA-Z0-9_-]/.test(id)) {
    return NextResponse.json({ error: "Invalid water body ID" }, { status: 400 });
  }

  try {
    const site = await prisma.waterBody.findUnique({
      where: { id },
      select: {
        id: true,
        lat: true,
        lng: true,
        areaM2: true,
        lastSentinelDate: true,
        validations: {
          take: 1,
          orderBy: { syncedAt: "desc" },
          select: { photoPath: true },
        },
      },
    });

    if (!site) {
      return NextResponse.json({ error: "Water body not found" }, { status: 404 });
    }

    // 1. If a verified field-validator photo exists for this specific feature ID, serve it
    const verifiedRel = site.validations[0]?.photoPath;
    if (verifiedRel && verifiedRel.startsWith("/uploads/")) {
      const safeName = path.basename(verifiedRel);
      const uploadPath = path.resolve(
        process.cwd(),
        process.env.UPLOAD_DIR ?? "./public/uploads",
        safeName
      );
      try {
        const buf = await fs.readFile(uploadPath);
        const ext = safeName.toLowerCase().endsWith(".png")
          ? "image/png"
          : safeName.toLowerCase().endsWith(".webp")
            ? "image/webp"
            : "image/jpeg";
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            "Content-Type": ext,
            "Cache-Control": "public, max-age=3600",
            "X-Thumbnail-Source": "FIELD_VERIFIED",
          },
        });
      } catch {
        // Fall through to real satellite crop if uploaded file missing on ephemeral disk
      }
    }

    // 2. Deterministic feature-ID disk cache for open Esri World Imagery satellite crop
    const cacheFile = path.join(THUMB_CACHE_DIR, `${site.id}.jpg`);
    try {
      const cachedBuf = await fs.readFile(cacheFile);
      if (cachedBuf.byteLength > 500) {
        return new NextResponse(new Uint8Array(cachedBuf), {
          status: 200,
          headers: {
            "Content-Type": "image/jpeg",
            "Cache-Control": "public, max-age=604800, immutable",
            "X-Thumbnail-Source": "OSM_ESRI_CACHED",
          },
        });
      }
    } catch {
      // Cache miss: fetch fresh satellite imagery centered on this feature's coordinates/polygon
    }

    let west = site.lng - 0.0045;
    let east = site.lng + 0.0045;
    let south = site.lat - 0.0034;
    let north = site.lat + 0.0034;

    const geomRows = await prisma.$queryRaw<Array<{ geojson: string | null }>>`
      SELECT ST_AsGeoJSON(geometry) AS geojson FROM "WaterBody" WHERE id = ${site.id}
    `;
    const rawGeo = geomRows[0]?.geojson;
    if (rawGeo) {
      try {
        const parsedGeo = JSON.parse(rawGeo) as GeoJSON.Geometry;
        if (parsedGeo.type === "Polygon" || parsedGeo.type === "MultiPolygon") {
          const [bW, bS, bE, bN] = turf.bbox(parsedGeo);
          const padLng = Math.max(0.0025, (bE - bW) * 0.45);
          const padLat = Math.max(0.0019, (bN - bS) * 0.45);
          west = bW - padLng;
          east = bE + padLng;
          south = bS - padLat;
          north = bN + padLat;
        }
      } catch {
        // Keep centroid bbox
      }
    } else if (site.areaM2 > 0) {
      const degSpan = Math.min(0.025, Math.max(0.0035, (Math.sqrt(site.areaM2) / 111320) * 1.8));
      west = site.lng - degSpan;
      east = site.lng + degSpan;
      south = site.lat - degSpan * 0.75;
      north = site.lat + degSpan * 0.75;
    }

    const esriUrl =
      `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export` +
      `?bbox=${west.toFixed(6)},${south.toFixed(6)},${east.toFixed(6)},${north.toFixed(6)}` +
      `&bboxSR=4326&imageSR=4326&size=320,240&format=jpg&f=image`;

    const res = await fetch(esriUrl, {
      headers: {
        "User-Agent": process.env.EXTERNAL_USER_AGENT ?? "JALDRISHTI/1.0 (ops@jaldrishti.org)",
      },
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Satellite imagery export returned HTTP ${res.status}` },
        { status: 502 }
      );
    }

    const arrBuf = await res.arrayBuffer();
    const imgBuf = Buffer.from(arrBuf);
    if (imgBuf.byteLength < 500) {
      return NextResponse.json({ error: "Empty imagery buffer" }, { status: 502 });
    }

    await fs.mkdir(THUMB_CACHE_DIR, { recursive: true });
    await fs.writeFile(cacheFile, imgBuf);

    return new NextResponse(new Uint8Array(imgBuf), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=604800, immutable",
        "X-Thumbnail-Source": "OSM_ESRI_LIVE",
      },
    });
  } catch (err) {
    console.error("[/api/waterbodies/[id]/thumbnail] Failed:", err);
    return NextResponse.json(
      { error: "Unable to fetch satellite thumbnail for feature" },
      { status: 502 }
    );
  }
}
