import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { enrichWaterBodyById } from "@/lib/services/enrichment";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.SCAN_AND_ENRICH);
  if (auth.error) return auth.error;

  try {
    const summary = await enrichWaterBodyById(context.params.id);
    await recordAuditLog({
      userId: auth.user.id,
      action: "WATERBODY_ENRICHED",
      entityType: "WaterBody",
      entityId: context.params.id,
      meta: {
        succeeded: summary.providersSucceeded,
        failed: summary.providersFailed,
        sentinelCount: summary.sentinelObservationsStored,
      },
      ip: extractClientIp(req),
    });
    return NextResponse.json({ summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Enrichment failed";
    return apiError(500, "ENRICHMENT_FAILED", message);
  }
}
