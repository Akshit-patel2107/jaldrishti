import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { prisma } from "./db";

export function extractClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip") ?? "127.0.0.1";
}

export async function recordAuditLog(params: {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  meta: Record<string, unknown>;
  ip?: string;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId: params.userId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metaJson: params.meta as Prisma.InputJsonValue,
      ip: params.ip ?? "127.0.0.1",
    },
  });
}
