import { JobStatus, Prisma, WaterBodySource, WaterBodyStatus } from "@prisma/client";
import * as turf from "@turf/turf";
import crypto from "node:crypto";
import { prisma } from "../db";
import { resolveDistrictFromNominatim } from "../external/nominatim";
import { fetchWaterBodiesFromOverpass } from "../external/overpass";
import { enrichWaterBodyById } from "./enrichment";

export interface ScanScope {
  districtId?: string;
  district?: string;
  state?: string;
  bbox?: { south: number; west: number; north: number; east: number };
  maxStructures: number;
  autoEnrichLimit: number;
}

async function updateJobProgress(
  jobId: string,
  stage: string,
  progress: Record<string, unknown>,
  status: JobStatus = JobStatus.RUNNING
) {
  await prisma.detectionJob.update({
    where: { id: jobId },
    data: {
      status,
      stage,
      progressJson: progress as Prisma.InputJsonValue,
    },
  });
}

export async function runDetectionJob(jobId: string): Promise<void> {
  const job = await prisma.detectionJob.findUnique({ where: { id: jobId } });
  if (!job) throw new Error(`DetectionJob ${jobId} not found`);

  const scope = job.scopeJson as unknown as ScanScope;
  await prisma.detectionJob.update({
    where: { id: jobId },
    data: {
      status: JobStatus.RUNNING,
      stage: "RESOLVING_DISTRICT",
      startedAt: new Date(),
    },
  });

  try {
    let districtRecord = scope.districtId
      ? await prisma.district.findUnique({ where: { id: scope.districtId } })
      : null;

    let scanBbox = scope.bbox;

    if (!districtRecord) {
      if (!scope.district || !scope.state) {
        throw new Error("District ID or district+state required to resolve boundary");
      }
      const resolved = await resolveDistrictFromNominatim(scope.district, scope.state);
      if (!resolved.ok) {
        throw new Error(`Nominatim boundary resolution failed: ${resolved.message}`);
      }
      const d = resolved.data;
      if (!scanBbox) scanBbox = d.bbox;

      districtRecord = await prisma.district.upsert({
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
          WHERE id = ${districtRecord.id}
        `;
      }
    } else if (!scanBbox) {
      const bboxRows = await prisma.$queryRaw<
        Array<{ south: number | null; west: number | null; north: number | null; east: number | null }>
      >`
        SELECT
          ST_YMin(boundary) AS south,
          ST_XMin(boundary) AS west,
          ST_YMax(boundary) AS north,
          ST_XMax(boundary) AS east
        FROM "District"
        WHERE id = ${districtRecord.id}
      `;
      const row = bboxRows[0];
      if (row && row.south !== null && row.west !== null && row.north !== null && row.east !== null) {
        const spanLat = row.north - row.south;
        const spanLng = row.east - row.west;
        // Clamp oversized district polygons (>0.45 deg) to focal core so public Overpass avoids XML 504 timeouts
        if (spanLat > 0.45 || spanLng > 0.45) {
          scanBbox = {
            south: Math.max(row.south, districtRecord.centroidLat - 0.2),
            west: Math.max(row.west, districtRecord.centroidLng - 0.2),
            north: Math.min(row.north, districtRecord.centroidLat + 0.2),
            east: Math.min(row.east, districtRecord.centroidLng + 0.2),
          };
        } else {
          scanBbox = { south: row.south, west: row.west, north: row.north, east: row.east };
        }
      } else {
        scanBbox = {
          south: districtRecord.centroidLat - 0.15,
          west: districtRecord.centroidLng - 0.15,
          north: districtRecord.centroidLat + 0.15,
          east: districtRecord.centroidLng + 0.15,
        };
      }
    }

    if (scanBbox.north - scanBbox.south > 0.45 || scanBbox.east - scanBbox.west > 0.45) {
      const midLat = (scanBbox.south + scanBbox.north) / 2;
      const midLng = (scanBbox.west + scanBbox.east) / 2;
      scanBbox = {
        south: midLat - 0.2,
        west: midLng - 0.2,
        north: midLat + 0.2,
        east: midLng + 0.2,
      };
    }

    await updateJobProgress(jobId, "OVERPASS_SCAN", {
      districtId: districtRecord.id,
      districtName: districtRecord.name,
      bbox: scanBbox,
    });

    const overpassRes = await fetchWaterBodiesFromOverpass(scanBbox, scope.maxStructures);
    if (!overpassRes.ok) {
      throw new Error(`Overpass scan failed (${overpassRes.errorCode}): ${overpassRes.message}`);
    }

    await updateJobProgress(jobId, "PERSISTING_STRUCTURES", {
      districtId: districtRecord.id,
      rawElements: overpassRes.data.rawElementCount,
      dedupedCandidates: overpassRes.data.candidates.length,
      droppedDuplicates: overpassRes.data.droppedDuplicates,
      truncated: overpassRes.data.truncated,
    });

    // Optional district boundary clip check if MultiPolygon exists
    const boundaryGeoRows = await prisma.$queryRaw<Array<{ geojson: string | null }>>`
      SELECT ST_AsGeoJSON(boundary) AS geojson FROM "District" WHERE id = ${districtRecord.id}
    `;
    const boundaryFeature = boundaryGeoRows[0]?.geojson
      ? (JSON.parse(boundaryGeoRows[0].geojson) as GeoJSON.MultiPolygon)
      : null;

    const insertedIds: string[] = [];
    let skippedOutsideBoundary = 0;

    for (const cand of overpassRes.data.candidates) {
      if (boundaryFeature && !scope.bbox) {
        try {
          const inside = turf.booleanPointInPolygon(turf.point([cand.lng, cand.lat]), boundaryFeature);
          if (!inside) {
            skippedOutsideBoundary += 1;
            continue;
          }
        } catch {
          // Keep if boundary check fails on malformed ring
        }
      }

      const provenancePayload = {
        overpass: {
          ...overpassRes.provenance,
          queryUrl: overpassRes.data.queryUrl,
        },
        osmTags: cand.tags,
        geometrySha256: crypto
          .createHash("sha256")
          .update(JSON.stringify(cand.geoJson))
          .digest("hex"),
      };

      const upserted = await prisma.waterBody.upsert({
        where: { osmId: cand.osmId },
        update: {
          name: cand.name,
          localName: cand.localName,
          type: cand.type,
          areaM2: cand.areaM2,
          lat: cand.lat,
          lng: cand.lng,
        },
        create: {
          osmId: cand.osmId,
          source: WaterBodySource.OSM,
          sourceUrl: cand.sourceUrl,
          name: cand.name,
          localName: cand.localName,
          type: cand.type,
          state: districtRecord.state,
          districtId: districtRecord.id,
          lat: cand.lat,
          lng: cand.lng,
          areaM2: cand.areaM2,
          status: WaterBodyStatus.DETECTED,
          provenanceJson: provenancePayload as Prisma.InputJsonValue,
        },
      });

      const geoJsonStr = JSON.stringify(cand.geoJson);
      await prisma.$executeRaw`
        UPDATE "WaterBody"
        SET geometry = ST_SetSRID(ST_GeomFromGeoJSON(${geoJsonStr}), 4326)
        WHERE id = ${upserted.id}
      `;

      insertedIds.push(upserted.id);
    }

    const toEnrich = insertedIds.slice(0, scope.autoEnrichLimit);
    let enrichedCount = 0;
    let partialFailures = 0;

    for (let i = 0; i < toEnrich.length; i++) {
      const wbId = toEnrich[i]!;
      await updateJobProgress(jobId, "ENRICHING_SITES", {
        districtId: districtRecord.id,
        persistedCount: insertedIds.length,
        enrichTotal: toEnrich.length,
        enrichIndex: i + 1,
        enrichedCount,
        partialFailures,
      });

      try {
        const summary = await enrichWaterBodyById(wbId);
        if (summary.providersSucceeded.length > 0) enrichedCount += 1;
        if (summary.providersFailed.length > 0) partialFailures += 1;
      } catch {
        partialFailures += 1;
      }
    }

    const finalStatus =
      partialFailures > 0 && enrichedCount === 0 && toEnrich.length > 0
        ? JobStatus.PARTIAL
        : JobStatus.SUCCEEDED;

    await prisma.detectionJob.update({
      where: { id: jobId },
      data: {
        status: finalStatus,
        stage: "COMPLETED",
        finishedAt: new Date(),
        progressJson: {
          districtId: districtRecord.id,
          persistedCount: insertedIds.length,
          enrichTotal: toEnrich.length,
          enrichedCount,
          partialFailures,
        },
        statsJson: {
          districtId: districtRecord.id,
          districtName: districtRecord.name,
          rawElements: overpassRes.data.rawElementCount,
          dedupedCandidates: overpassRes.data.candidates.length,
          droppedDuplicates: overpassRes.data.droppedDuplicates,
          skippedOutsideBoundary,
          persistedCount: insertedIds.length,
          enrichedCount,
          partialFailures,
          truncated: overpassRes.data.truncated,
        },
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Detection job failed";
    await prisma.detectionJob.update({
      where: { id: jobId },
      data: {
        status: JobStatus.FAILED,
        stage: "FAILED",
        finishedAt: new Date(),
        errorText: message,
      },
    });
  }
}
