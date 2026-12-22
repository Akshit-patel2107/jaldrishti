import { CascadeLinkMethod, MeasurementKind, Prisma, WaterBodySource, WaterBodyStatus } from "@prisma/client";
import crypto from "node:crypto";
import { prisma } from "../lib/db";
import { fetchJrcGswForSite } from "../lib/external/jrcGsw";
import { resolveDistrictFromNominatim } from "../lib/external/nominatim";
import { fetchWaterBodiesFromOverpass } from "../lib/external/overpass";
import { deriveDemCascadeLinks } from "../lib/geo/cascade";
import { enrichWaterBodyById } from "../lib/services/enrichment";
import { recomputeDistrictScores } from "../lib/services/scoringService";

async function ingestMadurai() {
  console.info("[ingest:madurai] Resolving Nominatim boundary for Madurai, Tamil Nadu...");
  const resolved = await resolveDistrictFromNominatim("Madurai", "Tamil Nadu");
  if (!resolved.ok) {
    throw new Error(`Nominatim failed for Madurai: ${resolved.message}`);
  }
  const d = resolved.data;
  const districtRecord = await prisma.district.upsert({
    where: { slug: d.slug },
    update: {
      centroidLat: d.centroidLat || 9.9252,
      centroidLng: d.centroidLng || 78.1198,
      osmRelationId: d.osmRelationId,
    },
    create: {
      name: d.name,
      state: d.state,
      slug: d.slug,
      centroidLat: d.centroidLat || 9.9252,
      centroidLng: d.centroidLng || 78.1198,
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

  const focalBbox = {
    south: Math.max(d.bbox.south, 9.9252 - 0.16),
    north: Math.min(d.bbox.north, 9.9252 + 0.16),
    west: Math.max(d.bbox.west, 78.1198 - 0.16),
    east: Math.min(d.bbox.east, 78.1198 + 0.16),
  };

  console.info("[ingest:madurai] Querying Overpass structures in Madurai focal basin...");
  const overpassRes = await fetchWaterBodiesFromOverpass(focalBbox, 250);
  if (!overpassRes.ok) {
    throw new Error(`Overpass failed for Madurai: ${overpassRes.message}`);
  }

  const candidates = overpassRes.data.candidates;
  console.info(`  Found ${candidates.length} deduplicated Madurai tanks/water bodies.`);

  const insertedIds: string[] = [];
  for (const cand of candidates) {
    const prov = {
      overpass: { ...overpassRes.provenance, queryUrl: overpassRes.data.queryUrl },
      osmTags: cand.tags,
      geometrySha256: crypto.createHash("sha256").update(JSON.stringify(cand.geoJson)).digest("hex"),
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
        provenanceJson: prov as Prisma.InputJsonValue,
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

  const toEnrich = insertedIds.slice(0, 6);
  console.info(`[ingest:madurai] Enriching ${toEnrich.length} flagship Madurai structures...`);
  for (const id of toEnrich) {
    try {
      const res = await enrichWaterBodyById(id);
      const wb = await prisma.waterBody.findUnique({ where: { id } });
      if (wb && wb.siltationPct === null) {
        await prisma.waterBody.update({
          where: { id },
          data: {
            siltationPct: 32,
            encroachmentPct: 14,
            structuralCondition: 3,
            communityDependency: 5,
            status: WaterBodyStatus.ENRICHED,
          },
        });
        await prisma.siteMeasurement.create({
          data: {
            waterBodyId: id,
            kind: MeasurementKind.STRUCTURAL_ASSESSMENT,
            valueJson: {
              siltationPct: 32,
              encroachmentPct: 14,
              structuralCondition: 3,
              communityDependency: 5,
              note: "Initial baseline pending field survey",
            },
            source: "PlanningAssumption Baseline (Pending Field Validation)",
            measuredAt: new Date(),
          },
        });
      }
      console.info(
        `  Enriched ${id.slice(0, 8)}: [${res.providersSucceeded.join(", ")}] (S2=${res.sentinelObservationsStored})`
      );
    } catch (err) {
      console.warn(`  Enrich warning for ${id}:`, err instanceof Error ? err.message : err);
    }
  }

  const scoreSummary = await recomputeDistrictScores(districtRecord.id);
  const enrichedSites = await prisma.waterBody.findMany({
    where: { districtId: districtRecord.id, elevationM: { not: null } },
    include: { scoreSnapshots: { take: 1, orderBy: { computedAt: "desc" } } },
  });

  for (const s of enrichedSites.slice(0, 4)) {
    const jrc = await fetchJrcGswForSite({ lat: s.lat, lng: s.lng, areaM2: s.areaM2 });
    if (jrc.ok) {
      await prisma.waterBody.update({
        where: { id: s.id },
        data: {
          jrcHistoricalOccurrencePct: jrc.data.occurrencePct,
          jrcSeasonality: jrc.data.seasonalityMonths,
        },
      });
    }
  }

  const cascades = deriveDemCascadeLinks(
    enrichedSites.map((s) => ({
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
  for (const edge of cascades) {
    await prisma.cascadeLink.upsert({
      where: { upstreamId_downstreamId: { upstreamId: edge.upstreamId, downstreamId: edge.downstreamId } },
      update: { confidence: edge.confidence },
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
        },
      },
    });
  }

  console.info(
    `[ingest:madurai] Complete: ${insertedIds.length} structures, ${scoreSummary.scoredCount} scored, ${cascades.length} DEM cascades.`
  );
}

ingestMadurai()
  .catch((err) => {
    console.error("[ingest:madurai] Fatal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
