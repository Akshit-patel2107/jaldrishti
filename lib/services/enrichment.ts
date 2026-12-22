import { Prisma, WaterBodyStatus } from "@prisma/client";
import { prisma } from "../db";
import { fetchNasaPowerRainfall } from "../external/nasaPower";
import { fetchSentinelObservationsForSite } from "../external/sentinelStac";
import { fetchSoilGridsProfile } from "../external/soilGrids";
import { analyzeTerrainFromTerrarium } from "../external/terrainTiles";
import { recomputeDistrictScores } from "./scoringService";

export interface EnrichmentSummary {
  waterBodyId: string;
  providersSucceeded: string[];
  providersFailed: Array<{ provider: string; errorCode: string; message: string }>;
  sentinelObservationsStored: number;
  status: WaterBodyStatus;
}

export async function enrichWaterBodyById(waterBodyId: string): Promise<EnrichmentSummary> {
  const site = await prisma.waterBody.findUnique({ where: { id: waterBodyId } });
  if (!site) {
    throw new Error(`WaterBody not found: ${waterBodyId}`);
  }

  const geomRows = await prisma.$queryRaw<Array<{ geojson: string | null }>>`
    SELECT ST_AsGeoJSON(geometry) AS geojson FROM "WaterBody" WHERE id = ${waterBodyId}
  `;
  let geoJson: GeoJSON.Polygon | GeoJSON.Point = {
    type: "Point",
    coordinates: [site.lng, site.lat],
  };
  const rawGeo = geomRows[0]?.geojson;
  if (rawGeo) {
    const parsed = JSON.parse(rawGeo) as GeoJSON.Geometry;
    if (parsed.type === "Polygon" || parsed.type === "Point") {
      geoJson = parsed;
    }
  }

  const existingProv = (site.provenanceJson ?? {}) as Record<string, unknown>;
  const providerErrors: Array<{ provider: string; errorCode: string; message: string }> = [];
  const providersSucceeded: string[] = [];

  const [rainRes, soilRes, terrainRes, sentinelRes] = await Promise.all([
    fetchNasaPowerRainfall(site.lat, site.lng),
    fetchSoilGridsProfile(site.lat, site.lng),
    analyzeTerrainFromTerrarium({ lat: site.lat, lng: site.lng, areaM2: site.areaM2 }),
    fetchSentinelObservationsForSite({
      lat: site.lat,
      lng: site.lng,
      areaM2: site.areaM2,
      geometry: geoJson,
      limit: 5,
    }),
  ]);

  const updateData: Prisma.WaterBodyUpdateInput = {};
  const nextProvenance: Record<string, unknown> = {
    ...existingProv,
    lastEnrichedAt: new Date().toISOString(),
  };

  if (rainRes.ok) {
    providersSucceeded.push("NASA_POWER");
    updateData.rainfallMmYr = rainRes.data.rainfallMmYr;
    updateData.rainfallPeriodStart = rainRes.data.periodStart;
    updateData.rainfallPeriodEnd = rainRes.data.periodEnd;
    nextProvenance.nasaPower = rainRes.provenance;
    nextProvenance.validRainfallYears = rainRes.data.validYears;
    nextProvenance.annualTotalsMm = rainRes.data.annualTotalsMm;
    // Keep daily precip compact for exact SCS-CN calculation
    nextProvenance.dailyPrecipMm = rainRes.data.dailySeriesMm;
  } else {
    providerErrors.push({
      provider: "NASA_POWER",
      errorCode: rainRes.errorCode,
      message: rainRes.message,
    });
  }

  if (soilRes.ok) {
    providersSucceeded.push("SOILGRIDS");
    updateData.soilSandPct = soilRes.data.sandPct;
    updateData.soilSiltPct = soilRes.data.siltPct;
    updateData.soilClayPct = soilRes.data.clayPct;
    updateData.soilTextureClass = soilRes.data.textureClass;
    updateData.soilHsg = soilRes.data.hsg;
    nextProvenance.soilGrids = soilRes.provenance;
  } else {
    providerErrors.push({
      provider: "SOILGRIDS",
      errorCode: soilRes.errorCode,
      message: soilRes.message,
    });
  }

  if (terrainRes.ok) {
    providersSucceeded.push("AWS_TERRARIUM");
    updateData.elevationM = terrainRes.data.elevationM;
    updateData.slopePct = terrainRes.data.slopePct;
    updateData.catchmentAreaM2 = terrainRes.data.catchmentAreaM2;
    nextProvenance.terrain = {
      ...terrainRes.provenance,
      methodNote: terrainRes.data.methodNote,
      zoom: terrainRes.data.zoom,
      cellSizeM: terrainRes.data.cellSizeM,
    };
  } else {
    providerErrors.push({
      provider: "AWS_TERRARIUM",
      errorCode: terrainRes.errorCode,
      message: terrainRes.message,
    });
  }

  let sentinelObservationsStored = 0;
  if (sentinelRes.ok) {
    providersSucceeded.push("SENTINEL_2_L2A");
    const newest = sentinelRes.data[0];
    if (newest) {
      updateData.lastSentinelSceneId = newest.sceneId;
      updateData.lastSentinelDate = newest.acquiredAt;
      updateData.lastNdwi = newest.ndwiMean;
      updateData.lastNdvi = newest.ndviMean;
      updateData.lastWaterSpreadM2 = newest.waterSpreadM2;
    }
    nextProvenance.sentinel = sentinelRes.provenance;

    for (const obs of sentinelRes.data) {
      await prisma.waterIndexObservation.upsert({
        where: {
          waterBodyId_sceneId: {
            waterBodyId: site.id,
            sceneId: obs.sceneId,
          },
        },
        update: {
          cloudCoverPct: obs.cloudCoverPct,
          ndwiMean: obs.ndwiMean,
          ndviMean: obs.ndviMean,
          mndwiMean: obs.mndwiMean,
          waterSpreadM2: obs.waterSpreadM2,
          sampleCount: obs.sampleCount,
          processingVersion: obs.processingVersion,
          assetsJson: obs.assetsJson as Prisma.InputJsonValue,
          provenanceJson: sentinelRes.provenance as unknown as Prisma.InputJsonValue,
        },
        create: {
          waterBodyId: site.id,
          provider: "SENTINEL_2_L2A",
          sceneId: obs.sceneId,
          acquiredAt: obs.acquiredAt,
          cloudCoverPct: obs.cloudCoverPct,
          ndwiMean: obs.ndwiMean,
          ndviMean: obs.ndviMean,
          mndwiMean: obs.mndwiMean,
          waterSpreadM2: obs.waterSpreadM2,
          sampleCount: obs.sampleCount,
          processingVersion: obs.processingVersion,
          assetsJson: obs.assetsJson as Prisma.InputJsonValue,
          provenanceJson: sentinelRes.provenance as unknown as Prisma.InputJsonValue,
        },
      });
      sentinelObservationsStored += 1;
    }
  } else {
    providerErrors.push({
      provider: "SENTINEL_2_L2A",
      errorCode: sentinelRes.errorCode,
      message: sentinelRes.message,
    });
  }

  nextProvenance.enrichmentErrors = providerErrors;
  updateData.provenanceJson = nextProvenance as Prisma.InputJsonValue;

  const hasCorePhysical =
    (updateData.rainfallMmYr !== undefined || site.rainfallMmYr !== null) &&
    (updateData.soilHsg !== undefined || site.soilHsg !== null) &&
    (updateData.catchmentAreaM2 !== undefined || site.catchmentAreaM2 !== null);

  let nextStatus = site.status;
  if (site.status === WaterBodyStatus.DETECTED && hasCorePhysical) {
    nextStatus = WaterBodyStatus.ENRICHED;
    updateData.status = WaterBodyStatus.ENRICHED;
  }

  await prisma.waterBody.update({
    where: { id: site.id },
    data: updateData,
  });

  await recomputeDistrictScores(site.districtId);

  return {
    waterBodyId: site.id,
    providersSucceeded,
    providersFailed: providerErrors,
    sentinelObservationsStored,
    status: nextStatus,
  };
}
