import crypto from "node:crypto";

function normalizeValue(val: unknown): unknown {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return String(val);
    return Number(val.toFixed(6));
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (Array.isArray(val)) {
    return val.map(normalizeValue);
  }
  if (typeof val === "object") {
    const record = val as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const normalized = normalizeValue(record[key]);
      if (normalized !== undefined) {
        sorted[key] = normalized;
      }
    }
    return sorted;
  }
  return val;
}

export function canonicalizeJson(payload: unknown): string {
  return JSON.stringify(normalizeValue(payload));
}

export function computeCanonicalSha256(payload: unknown): string {
  const canonical = canonicalizeJson(payload);
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function verifyCanonicalSha256(
  payload: unknown,
  expectedSha256: string
): { valid: boolean; recomputedSha256: string } {
  const recomputedSha256 = computeCanonicalSha256(payload);
  return {
    valid: recomputedSha256.toLowerCase() === expectedSha256.toLowerCase(),
    recomputedSha256,
  };
}
