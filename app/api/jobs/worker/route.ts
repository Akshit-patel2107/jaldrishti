import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { claimNextJob, completeJob, failJob } from "@/lib/cache/jobQueue";
import { ROLE_CAPABILITIES } from "@/lib/rbac";
import { enrichWaterBodyById } from "@/lib/services/enrichment";
import { runDetectionJob } from "@/lib/services/scanRunner";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.SCAN_AND_ENRICH);
  if (auth.error) return auth.error;

  const job = await claimNextJob(["DETECTION_SCAN", "ENRICH_WATERBODY"]);
  if (!job) {
    return NextResponse.json({ processed: false, message: "No queued jobs ready" });
  }

  const payload = job.payloadJson as Record<string, string>;
  try {
    if (job.type === "DETECTION_SCAN" && payload.detectionJobId) {
      await runDetectionJob(payload.detectionJobId);
    } else if (job.type === "ENRICH_WATERBODY" && payload.waterBodyId) {
      await enrichWaterBodyById(payload.waterBodyId);
    }
    await completeJob(job.id);
    return NextResponse.json({ processed: true, jobId: job.id, type: job.type });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Worker job execution failed";
    await failJob(job.id, message, job.attempts);
    return NextResponse.json(
      { processed: false, jobId: job.id, error: message },
      { status: 500 }
    );
  }
}
