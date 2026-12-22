import { UserRole, ValidatorRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyCsrfOrigin } from "@/lib/auth";
import { fetchExternalJson } from "@/lib/external/http";
import { hasAnyRole, ROLE_CAPABILITIES } from "@/lib/rbac";
import {
  optimizePlanSchema,
  scanJobSchema,
  validationPayloadSchema,
} from "@/lib/zod-schemas";
import { z } from "zod";

describe("RBAC & CSRF Security Controls", () => {
  it("enforces role permissions across capabilities", () => {
    expect(hasAnyRole(UserRole.VIEWER, ROLE_CAPABILITIES.SCAN_AND_ENRICH)).toBe(false);
    expect(hasAnyRole(UserRole.FIELD_VALIDATOR, ROLE_CAPABILITIES.VALIDATE_FIELD)).toBe(true);
    expect(hasAnyRole(UserRole.FIELD_VALIDATOR, ROLE_CAPABILITIES.OPTIMIZE_AND_PLAN)).toBe(false);
    expect(hasAnyRole(UserRole.CSR_FUNDER, ROLE_CAPABILITIES.MONITOR_AND_MRV)).toBe(true);
    expect(hasAnyRole(UserRole.GOVT_PLANNER, ROLE_CAPABILITIES.ADMIN_ONLY)).toBe(false);
    expect(hasAnyRole(UserRole.ADMIN, ROLE_CAPABILITIES.ADMIN_ONLY)).toBe(true);
  });

  it("rejects cross-origin POST requests via CSRF check", () => {
    const crossOriginReq = new NextRequest("https://jaldrishti.org/api/plans/optimize", {
      method: "POST",
      headers: {
        host: "jaldrishti.org",
        origin: "https://evil.example.com",
      },
    });
    expect(verifyCsrfOrigin(crossOriginReq)).toBe(false);

    const sameOriginReq = new NextRequest("https://jaldrishti.org/api/plans/optimize", {
      method: "POST",
      headers: {
        host: "jaldrishti.org",
        origin: "https://jaldrishti.org",
      },
    });
    expect(verifyCsrfOrigin(sameOriginReq)).toBe(true);
  });
});

describe("Zod API Input Schemas", () => {
  it("validates scan, optimize, and community validation payloads", () => {
    expect(
      scanJobSchema.safeParse({ district: "Alwar", state: "Rajasthan", maxStructures: 100 }).success
    ).toBe(true);
    expect(scanJobSchema.safeParse({ maxStructures: 100 }).success).toBe(false);

    expect(
      optimizePlanSchema.safeParse({
        districtId: "dist_1",
        budgetInr: 2_500_000,
        objective: "MAX_RECHARGE",
      }).success
    ).toBe(true);
    expect(
      optimizePlanSchema.safeParse({
        districtId: "dist_1",
        budgetInr: 100, // below min 100,000 INR
      }).success
    ).toBe(false);

    expect(
      validationPayloadSchema.safeParse({
        validatorName: "Ramesh Kumar",
        role: ValidatorRole.PANCHAYAT,
        lat: 27.55,
        lng: 76.63,
        gpsAccuracyM: 8.5,
        encroachmentFlag: false,
        dependencyFlag: true,
        siltationObservedPct: 35,
        notes: "North embankment siltation verified on site.",
        submittedOfflineAt: new Date().toISOString(),
        idempotencyKey: "val-2026-0001-uuid",
      }).success
    ).toBe(true);
  });
});

describe("External HTTP Retry & Zod Guard (Test-only mock)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries transient 503 and returns Zod-validated payload", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        if (calls === 1) {
          return new Response("Service Unavailable", { status: 503 });
        }
        return new Response(JSON.stringify({ value: 42 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );

    const res = await fetchExternalJson({
      provider: "TEST_PROVIDER",
      url: "https://example.test/data",
      ttlMs: 60_000,
      minIntervalMs: 10,
      bypassCache: true,
      schema: z.object({ value: z.number() }),
    });

    expect(calls).toBe(2);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.value).toBe(42);
    }
  }, 15_000);
});
