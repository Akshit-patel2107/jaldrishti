import { JobStatus, Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { extractClientIp, recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { enqueueJob } from "@/lib/cache/jobQueue";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";
import { runDetectionJob } from "@/lib/services/scanRunner";
import { scanJobSchema } from "@/lib/zod-schemas";

export const runtime = "nodejs";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ jobs: [], dbConnected: false });
  }
  try {
    const jobs = await prisma.detectionJob.findMany({
      take: 20,
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ jobs, dbConnected: true });
  } catch (err) {
    console.error("[/api/jobs/scan] GET failed:", err);
    return NextResponse.json({ jobs: [], dbConnected: false });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.SCAN_AND_ENRICH);
  if (auth.error) return auth.error;

  const rl = checkRateLimit(`scan:${auth.user.id}`, 10, 5 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(429, "RATE_LIMITED", "Scan job rate limit exceeded. Wait a few minutes.");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }

  const parsed = scanJobSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Invalid scan job request", parsed.error.flatten());
  }

  const job = await prisma.detectionJob.create({
    data: {
      requestedByUserId: auth.user.id,
      scopeJson: parsed.data as unknown as Prisma.InputJsonValue,
      status: JobStatus.QUEUED,
      stage: "QUEUED",
      progressJson: { message: "Queued for Overpass & enrichment worker" },
    },
  });

  await enqueueJob("DETECTION_SCAN", { detectionJobId: job.id });

  await recordAuditLog({
    userId: auth.user.id,
    action: "DETECTION_JOB_CREATED",
    entityType: "DetectionJob",
    entityId: job.id,
    meta: parsed.data,
    ip: extractClientIp(req),
  });

  void runDetectionJob(job.id);

  return NextResponse.json(
    {
      jobId: job.id,
      status: job.status,
      stage: job.stage,
    },
    { status: 202 }
  );
}
