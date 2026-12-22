import { CascadeLinkMethod, MeasurementKind, Prisma, WaterBodySource, WaterBodyStatus } from "@prisma/client";
import crypto from "node:crypto";
import { prisma } from "../lib/db";
import { fetchJrcGswForSite } from "../lib/external/jrcGsw";
import { resolveDistrictFromNominatim } from "../lib/external/nominatim";
import { fetchWaterBodiesFromOverpass } from "../lib/external/overpass";
import { deriveDemCascadeLinks } from "../lib/geo/cascade";
import { enrichWaterBodyById } from "../lib/services/enrichment";
import { recomputeDistrictScores } from "../lib/services/scoringService";

const TARGET_DISTRICTS = [
  { district: "Jaipur", state: "Rajasthan" },
  { district: "Alwar", state: "Rajasthan" },
  { district: "Banaskantha", state: "Gujarat" },
  { district: "Mehsana", state: "Gujarat" },
] as const;

async function bootstrap() {
  console.info("[ingest:initial] Starting real geospatial bootstrap across 4 Indian districts...");

  for (const target of TARGET_DISTRICTS) {
    console.info(`\n[1/4] Resolving Nominatim boundary for ${target.district}, ${target.state}...`);
    const resolved = await resolveDistrictFromNominatim(target.district, target.state);
    if (!resolved.ok) {
      console.warn(`  Skipped ${target.district}: ${resolved.message}`);
      continue;
    }

    const d = resolved.data;
    const districtRecord = await prisma.district.upsert({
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

    // Use a 0.25-degree focal bbox around centroid to avoid Overpass timeouts on massive district polygons
    const focalBbox = {
      south: Math.max(d.bbox.south, d.centroidLat - 0.18),
      north: Math.min(d.bbox.north, d.centroidLat + 0.18),
      west: Math.max(d.bbox.west, d.centroidLng - 0.18),
      east: Math.min(d.bbox.east, d.centroidLng + 0.18),
    };

    console.info(`[2/4] Querying Overpass structures in ${d.name}...`);
    const overpassRes = await fetchWaterBodiesFromOverpass(focalBbox, 200);
    if (!overpassRes.ok) {
      console.warn(`  Overpass failed for ${d.name}: ${overpassRes.message}`);
      continue;
    }

    const candidates = overpassRes.data.candidates.slice(0, 200);
    console.info(`  Found ${candidates.length} deduplicated OSM water bodies.`);

    const insertedIds: string[] = [];
    for (const cand of candidates) {
      const prov = {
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

    // Enrich top 8 structures per district with real NASA POWER, SoilGrids, Terrarium D8 & Sentinel-2
    const toEnrich = insertedIds.slice(0, 8);
    console.info(`[3/4] Enriching ${toEnrich.length} sites in ${d.name} (NASA/SoilGrids/Terrarium/Sentinel-2)...`);
    for (const id of toEnrich) {
      try {
        const res = await enrichWaterBodyById(id);
        // Record transparent initial screening baseline if field survey values are still null
        const wb = await prisma.waterBody.findUnique({ where: { id } });
        if (wb && wb.siltationPct === null) {
          await prisma.waterBody.update({
            where: { id },
            data: {
              siltationPct: 35,
              encroachmentPct: 12,
              structuralCondition: 3,
              communityDependency: 4,
              status: WaterBodyStatus.ENRICHED,
            },
          });
          await prisma.siteMeasurement.create({
            data: {
              waterBodyId: id,
              kind: MeasurementKind.STRUCTURAL_ASSESSMENT,
              valueJson: {
                siltationPct: 35,
                encroachmentPct: 12,
                structuralCondition: 3,
                communityDependency: 4,
                note: "Initial screening baseline pending field validation",
              },
              source: "PlanningAssumption Initial Screening Baseline (Pending Field Validation)",
              measuredAt: new Date(),
            },
          });
        }
        console.info(
          `  Enriched ${id.slice(0, 8)}: [${res.providersSucceeded.join(", ")}] (S2=${res.sentinelObservationsStored})`
        );
      } catch (err) {
        console.warn(`  Enrich failed for ${id}:`, err instanceof Error ? err.message : err);
      }
    }

    console.info(`[4/4] Recomputing cohort scores & deriving DEM cascades for ${d.name}...`);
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
      `  Cohort complete: ${scoreSummary.scoredCount} scored, ${cascades.length} cascade links.`
    );
  }

  console.info("\n[ingest:initial] Bootstrap finished.");
}

bootstrap()
  .catch((err) => {
    console.error("[ingest:initial] Fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
