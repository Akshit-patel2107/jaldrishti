import { Prisma } from "@prisma/client";
import crypto from "node:crypto";
import { prisma } from "../db";

export interface ProvenanceEntry {
  provider: string;
  url: string;
  fetchedAt: string;
  cached: boolean;
  stale: boolean;
  note?: string;
}

export function buildRequestKey(
  provider: string,
  url: string,
  body?: unknown
): string {
  const raw = `${provider}:${url}:${body ? JSON.stringify(body) : ""}`;
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function getCachedExternalPayload(requestKey: string): Promise<{
  found: boolean;
  fresh: boolean;
  payload: unknown;
  fetchedAt: Date;
  requestUrl: string;
  errorText: string | null;
} | null> {
  try {
    const row = await prisma.externalFetchCache.findUnique({
      where: { requestKey },
    });
    if (!row) return null;
    const fresh = row.expiresAt.getTime() > Date.now() && row.statusCode >= 200 && row.statusCode < 300;
    return {
      found: true,
      fresh,
      payload: row.payloadJson,
      fetchedAt: row.fetchedAt,
      requestUrl: row.requestUrl,
      errorText: row.errorText,
    };
  } catch {
    return null;
  }
}

export async function upsertExternalCache(params: {
  provider: string;
  requestKey: string;
  requestUrl: string;
  statusCode: number;
  payloadJson: unknown;
  ttlMs: number;
  errorText?: string | null;
}): Promise<void> {
  try {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + params.ttlMs);
    await prisma.externalFetchCache.upsert({
      where: { requestKey: params.requestKey },
      update: {
        statusCode: params.statusCode,
        payloadJson: params.payloadJson as Prisma.InputJsonValue,
        fetchedAt: now,
        expiresAt,
        errorText: params.errorText ?? null,
      },
      create: {
        provider: params.provider,
        requestKey: params.requestKey,
        requestUrl: params.requestUrl,
        statusCode: params.statusCode,
        payloadJson: params.payloadJson as Prisma.InputJsonValue,
        fetchedAt: now,
        expiresAt,
        errorText: params.errorText ?? null,
      },
    });
  } catch {
    // Cache persistence failures must never fabricate data; log silently if DB unavailable in unit tests
  }
}
