import { z } from "zod";
import {
  classifyUsdaSoilTexture,
  deriveHsgFromTexture,
  type HydrologicSoilGroup,
  type UsdaTextureClass,
} from "../hydro/soil";
import { fetchExternalJson, type ExternalResult } from "./http";

const soilGridsLayerSchema = z.object({
  name: z.string(),
  unit_measure: z
    .object({
      conversion_factor: z.number().optional(),
      mapped_units: z.string().optional(),
    })
    .optional(),
  depths: z.array(
    z.object({
      label: z.string(),
      values: z.object({
        mean: z.number().nullable(),
      }),
    })
  ),
});

const soilGridsResponseSchema = z.object({
  properties: z.object({
    layers: z.array(soilGridsLayerSchema),
  }),
});

export interface SoilGridsProfile {
  sandPct: number;
  siltPct: number;
  clayPct: number;
  textureClass: UsdaTextureClass;
  hsg: HydrologicSoilGroup;
  methodVersion: string;
}

export function parseSoilGridsPayload(
  raw: z.infer<typeof soilGridsResponseSchema>
): SoilGridsProfile | null {
  const findMean = (name: string): number | null => {
    const layer = raw.properties.layers.find((l) => l.name === name);
    const depth = layer?.depths.find((d) => d.label === "0-5cm") ?? layer?.depths[0];
    const meanVal = depth?.values.mean ?? null;
    if (meanVal === null || !Number.isFinite(meanVal)) return null;
    // ISRIC SoilGrids returns g/kg (0..1000) -> convert to %
    return Math.round((meanVal / 10) * 10) / 10;
  };

  const sandPct = findMean("sand");
  const siltPct = findMean("silt");
  const clayPct = findMean("clay");
  if (sandPct === null || siltPct === null || clayPct === null) {
    return null;
  }

  const textureClass = classifyUsdaSoilTexture(sandPct, siltPct, clayPct);
  const hsg = deriveHsgFromTexture(textureClass);

  return {
    sandPct,
    siltPct,
    clayPct,
    textureClass,
    hsg,
    methodVersion: "ISRIC_SOILGRIDS_V2_0_5CM_USDA_HSG_V1",
  };
}

export async function fetchSoilGridsProfile(
  lat: number,
  lng: number
): Promise<ExternalResult<SoilGridsProfile>> {
  const baseUrl =
    process.env.SOILGRIDS_URL ?? "https://rest.isric.org/soilgrids/v2.0/properties/query";
  const url = `${baseUrl}?lon=${lng.toFixed(5)}&lat=${lat.toFixed(
    5
  )}&property=sand&property=silt&property=clay&depth=0-5cm&value=mean`;

  const res = await fetchExternalJson({
    provider: "SOILGRIDS",
    url,
    ttlMs: 90 * 24 * 60 * 60 * 1000,
    timeoutMs: 30_000,
    minIntervalMs: 500,
    schema: soilGridsResponseSchema,
  });

  if (!res.ok) return res;

  const profile = parseSoilGridsPayload(res.data);
  if (!profile) {
    return {
      ok: false,
      errorCode: "SOILGRIDS_NO_DATA",
      message: "SoilGrids returned null mean values at this coordinate",
      url,
    };
  }

  return {
    ok: true,
    data: profile,
    provenance: {
      ...res.provenance,
      note: "Derived HSG from SoilGrids 0-5cm texture",
    },
  };
}
