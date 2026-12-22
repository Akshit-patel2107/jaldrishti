import { z } from "zod";
import {
  buildRequestKey,
  getCachedExternalPayload,
  upsertExternalCache,
  type ProvenanceEntry,
} from "../cache/provenance";

export type ExternalResult<T> =
  | {
      ok: true;
      data: T;
      provenance: ProvenanceEntry;
    }
  | {
      ok: false;
      errorCode: string;
      message: string;
      url: string;
      statusCode?: number;
    };

interface ProviderState {
  lastRequestAt: number;
  consecutiveFailures: number;
  circuitOpenUntil: number;
  queue: Promise<void>;
}

const providerStates = new Map<string, ProviderState>();

function getProviderState(provider: string): ProviderState {
  let state = providerStates.get(provider);
  if (!state) {
    state = {
      lastRequestAt: 0,
      consecutiveFailures: 0,
      circuitOpenUntil: 0,
      queue: Promise.resolve(),
    };
    providerStates.set(provider, state);
  }
  return state;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function scheduleRateLimited<T>(
  provider: string,
  minIntervalMs: number,
  fn: () => Promise<T>
): Promise<T> {
  const state = getProviderState(provider);
  const prev = state.queue;
  let release!: () => void;
  state.queue = new Promise<void>((res) => {
    release = res;
  });

  await prev;
  try {
    const elapsed = Date.now() - state.lastRequestAt;
    if (elapsed < minIntervalMs) {
      await sleep(minIntervalMs - elapsed);
    }
    state.lastRequestAt = Date.now();
    return await fn();
  } finally {
    release();
  }
}

export function getExternalUserAgent(): string {
  return (
    process.env.EXTERNAL_USER_AGENT ??
    "JALDRISHTI/1.0 (https://jaldrishti.org; ops@jaldrishti.org)"
  );
}

export async function fetchExternalJson<T>(options: {
  provider: string;
  url: string;
  method?: "GET" | "POST";
  body?: unknown;
  headers?: Record<string, string>;
  ttlMs: number;
  timeoutMs?: number;
  minIntervalMs?: number;
  schema: z.ZodType<T>;
  bypassCache?: boolean;
}): Promise<ExternalResult<T>> {
  const {
    provider,
    url,
    method = "GET",
    body,
    headers = {},
    ttlMs,
    timeoutMs = 30_000,
    minIntervalMs = 350,
    schema,
    bypassCache = false,
  } = options;

  const requestKey = buildRequestKey(provider, url, body);

  if (!bypassCache) {
    const cached = await getCachedExternalPayload(requestKey);
    if (cached && cached.fresh) {
      const parsed = schema.safeParse(cached.payload);
      if (parsed.success) {
        return {
          ok: true,
          data: parsed.data,
          provenance: {
            provider,
            url,
            fetchedAt: cached.fetchedAt.toISOString(),
            cached: true,
            stale: false,
          },
        };
      }
    }
  }

  const state = getProviderState(provider);
  if (state.circuitOpenUntil > Date.now()) {
    const staleCached = await getCachedExternalPayload(requestKey);
    if (staleCached) {
      const parsed = schema.safeParse(staleCached.payload);
      if (parsed.success) {
        return {
          ok: true,
          data: parsed.data,
          provenance: {
            provider,
            url,
            fetchedAt: staleCached.fetchedAt.toISOString(),
            cached: true,
            stale: true,
            note: "Circuit breaker open; served last cached verified response",
          },
        };
      }
    }
    return {
      ok: false,
      errorCode: "CIRCUIT_OPEN",
      message: `${provider} circuit breaker is open after repeated failures`,
      url,
    };
  }

  let lastErrorMessage = "Unknown external request error";
  let lastStatusCode: number | undefined;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) {
      const backoff = Math.pow(2, attempt) * 600 + Math.floor(Math.random() * 400);
      await sleep(backoff);
    }

    try {
      const res = await scheduleRateLimited(provider, minIntervalMs, async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          return await fetch(url, {
            method,
            headers: {
              "User-Agent": getExternalUserAgent(),
              Accept: "application/json",
              ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
              ...headers,
            },
            ...(body !== undefined
              ? { body: typeof body === "string" ? body : JSON.stringify(body) }
              : {}),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }
      });

      lastStatusCode = res.status;
      if (!res.ok) {
        lastErrorMessage = `${provider} returned HTTP ${res.status}`;
        if (res.status >= 500 || res.status === 429) {
          continue;
        }
        break;
      }

      const rawJson: unknown = await res.json();
      const parsed = schema.safeParse(rawJson);
      if (!parsed.success) {
        lastErrorMessage = `${provider} response failed Zod schema validation`;
        break;
      }

      state.consecutiveFailures = 0;
      state.circuitOpenUntil = 0;

      await upsertExternalCache({
        provider,
        requestKey,
        requestUrl: url,
        statusCode: res.status,
        payloadJson: rawJson,
        ttlMs,
      });

      return {
        ok: true,
        data: parsed.data,
        provenance: {
          provider,
          url,
          fetchedAt: new Date().toISOString(),
          cached: false,
          stale: false,
        },
      };
    } catch (err) {
      lastErrorMessage = err instanceof Error ? err.message : "Network request failed";
    }
  }

  state.consecutiveFailures += 1;
  if (state.consecutiveFailures >= 5) {
    state.circuitOpenUntil = Date.now() + 60_000;
  }

  const staleCached = await getCachedExternalPayload(requestKey);
  if (staleCached) {
    const parsed = schema.safeParse(staleCached.payload);
    if (parsed.success) {
      return {
        ok: true,
        data: parsed.data,
        provenance: {
          provider,
          url,
          fetchedAt: staleCached.fetchedAt.toISOString(),
          cached: true,
          stale: true,
          note: `Live request failed (${lastErrorMessage}); served last cached verified response`,
        },
      };
    }
  }

  return {
    ok: false,
    errorCode: lastStatusCode === 429 ? "RATE_LIMITED" : "PROVIDER_UNAVAILABLE",
    message: lastErrorMessage,
    url,
    statusCode: lastStatusCode,
  };
}

export async function fetchExternalBuffer(options: {
  provider: string;
  url: string;
  timeoutMs?: number;
  minIntervalMs?: number;
}): Promise<
  | { ok: true; buffer: Buffer; fetchedAt: string }
  | { ok: false; errorCode: string; message: string; statusCode?: number }
> {
  const { provider, url, timeoutMs = 25_000, minIntervalMs = 120 } = options;

  let lastMsg = "Failed to fetch binary resource";
  let lastStatus: number | undefined;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) {
      await sleep(Math.pow(2, attempt) * 400 + Math.floor(Math.random() * 250));
    }
    try {
      const res = await scheduleRateLimited(provider, minIntervalMs, async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          return await fetch(url, {
            headers: { "User-Agent": getExternalUserAgent() },
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }
      });
      lastStatus = res.status;
      if (!res.ok) {
        lastMsg = `${provider} HTTP ${res.status}`;
        if (res.status >= 500 || res.status === 429) continue;
        break;
      }
      const arr = await res.arrayBuffer();
      return {
        ok: true,
        buffer: Buffer.from(arr),
        fetchedAt: new Date().toISOString(),
      };
    } catch (err) {
      lastMsg = err instanceof Error ? err.message : "Network error";
    }
  }

  return {
    ok: false,
    errorCode: "BINARY_FETCH_FAILED",
    message: lastMsg,
    statusCode: lastStatus,
  };
}
