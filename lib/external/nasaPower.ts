import { z } from "zod";
import { fetchExternalJson, type ExternalResult } from "./http";

const nasaPowerSchema = z.object({
  properties: z.object({
    parameter: z.object({
      PRECTOTCORR: z.record(z.string(), z.number()),
    }),
  }),
});

export interface DailyPrecipPoint {
  date: string;
  precipMm: number;
}

export interface NasaPowerRainfallData {
  rainfallMmYr: number;
  periodStart: Date;
  periodEnd: Date;
  validYears: number;
  validDays: number;
  annualTotalsMm: Record<string, number>;
  dailySeriesMm: DailyPrecipPoint[];
  requestUrl: string;
}

export function aggregateNasaPowerDailySeries(
  rawSeries: Record<string, number>
): {
  rainfallMmYr: number | null;
  validYears: number;
  validDays: number;
  annualTotalsMm: Record<string, number>;
  dailySeriesMm: DailyPrecipPoint[];
  firstDate: string | null;
  lastDate: string | null;
} {
  const byYear = new Map<string, { sum: number; count: number }>();
  const dailySeriesMm: DailyPrecipPoint[] = [];

  const sortedKeys = Object.keys(rawSeries).sort();
  let firstDate: string | null = null;
  let lastDate: string | null = null;

  for (const dayKey of sortedKeys) {
    const val = rawSeries[dayKey];
    if (val === undefined || !Number.isFinite(val) || val < -900 || val > 900 || val < 0) {
      continue;
    }
    const year = dayKey.slice(0, 4);
    if (!/^\d{4}$/.test(year)) continue;
    if (!firstDate) firstDate = dayKey;
    lastDate = dayKey;

    dailySeriesMm.push({ date: dayKey, precipMm: val });
    const entry = byYear.get(year) ?? { sum: 0, count: 0 };
    entry.sum += val;
    entry.count += 1;
    byYear.set(year, entry);
  }

  const annualTotalsMm: Record<string, number> = {};
  const completeYears: number[] = [];

  for (const [year, info] of Array.from(byYear.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    if (info.count >= 300) {
      const rounded = Math.round(info.sum * 10) / 10;
      annualTotalsMm[year] = rounded;
      completeYears.push(rounded);
    }
  }

  if (completeYears.length === 0) {
    return {
      rainfallMmYr: null,
      validYears: 0,
      validDays: dailySeriesMm.length,
      annualTotalsMm,
      dailySeriesMm,
      firstDate,
      lastDate,
    };
  }

  const mean = completeYears.reduce((acc, v) => acc + v, 0) / completeYears.length;
  return {
    rainfallMmYr: Math.round(mean * 10) / 10,
    validYears: completeYears.length,
    validDays: dailySeriesMm.length,
    annualTotalsMm,
    dailySeriesMm,
    firstDate,
    lastDate,
  };
}

function parseYyyymmddToUtc(s: string): Date {
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(4, 6)) - 1;
  const d = Number(s.slice(6, 8));
  return new Date(Date.UTC(y, m, d));
}

export async function fetchNasaPowerRainfall(
  lat: number,
  lng: number
): Promise<ExternalResult<NasaPowerRainfallData>> {
  const currentYear = Math.min(new Date().getUTCFullYear() - 1, 2025);
  const startYear = currentYear - 4;
  const startStr = `${startYear}0101`;
  const endStr = `${currentYear}1231`;

  const baseUrl =
    process.env.NASA_POWER_URL ?? "https://power.larc.nasa.gov/api/temporal/daily/point";
  const url = `${baseUrl}?parameters=PRECTOTCORR&community=AG&longitude=${lng.toFixed(
    5
  )}&latitude=${lat.toFixed(5)}&start=${startStr}&end=${endStr}&format=JSON`;

  const res = await fetchExternalJson({
    provider: "NASA_POWER",
    url,
    ttlMs: 30 * 24 * 60 * 60 * 1000,
    timeoutMs: 35_000,
    minIntervalMs: 500,
    schema: nasaPowerSchema,
  });

  if (!res.ok) return res;

  const aggregated = aggregateNasaPowerDailySeries(res.data.properties.parameter.PRECTOTCORR);
  if (aggregated.rainfallMmYr === null || !aggregated.firstDate || !aggregated.lastDate) {
    return {
      ok: false,
      errorCode: "INSUFFICIENT_RAINFALL_DATA",
      message: "NASA POWER returned fewer than 300 valid days in any calendar year",
      url,
    };
  }

  return {
    ok: true,
    data: {
      rainfallMmYr: aggregated.rainfallMmYr,
      periodStart: parseYyyymmddToUtc(aggregated.firstDate),
      periodEnd: parseYyyymmddToUtc(aggregated.lastDate),
      validYears: aggregated.validYears,
      validDays: aggregated.validDays,
      annualTotalsMm: aggregated.annualTotalsMm,
      dailySeriesMm: aggregated.dailySeriesMm,
      requestUrl: url,
    },
    provenance: res.provenance,
  };
}
