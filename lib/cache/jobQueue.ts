import { JobStatus, Prisma } from "@prisma/client";
import { prisma } from "../db";

export async function enqueueJob(
  type: string,
  payload: Record<string, unknown>,
  runAfter = new Date()
) {
  return prisma.job.create({
    data: {
      type,
      payloadJson: payload as Prisma.InputJsonValue,
      status: JobStatus.QUEUED,
      attempts: 0,
      runAfter,
    },
  });
}

export async function claimNextJob(types?: string[]) {
  const now = new Date();
  const staleLockBefore = new Date(now.getTime() - 5 * 60 * 1000);

  const candidate = await prisma.job.findFirst({
    where: {
      ...(types && types.length > 0 ? { type: { in: types } } : {}),
      OR: [
        { status: JobStatus.QUEUED, runAfter: { lte: now } },
        { status: JobStatus.RUNNING, lockedAt: { lt: staleLockBefore } },
      ],
    },
    orderBy: [{ runAfter: "asc" }, { createdAt: "asc" }],
  });

  if (!candidate) return null;

  const updated = await prisma.job.updateMany({
    where: {
      id: candidate.id,
      status: candidate.status,
    },
    data: {
      status: JobStatus.RUNNING,
      lockedAt: now,
      attempts: { increment: 1 },
    },
  });

  if (updated.count === 0) return null;
  return prisma.job.findUnique({ where: { id: candidate.id } });
}

export async function completeJob(id: string) {
  return prisma.job.update({
    where: { id },
    data: {
      status: JobStatus.SUCCEEDED,
      lockedAt: null,
      errorText: null,
    },
  });
}

export async function failJob(id: string, errorText: string, attempts: number, maxAttempts = 3) {
  if (attempts >= maxAttempts) {
    return prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.FAILED,
        lockedAt: null,
        errorText,
      },
    });
  }
  const backoffSec = Math.pow(2, attempts) * 15 + Math.floor(Math.random() * 10);
  const runAfter = new Date(Date.now() + backoffSec * 1000);
  return prisma.job.update({
    where: { id },
    data: {
      status: JobStatus.QUEUED,
      lockedAt: null,
      runAfter,
      errorText,
    },
  });
}
