import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { verifyCanonicalSha256 } from "@/lib/mrv/hash";
import { apiError } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: { sha256: string } }
) {
  if (!isDatabaseConfigured()) {
    return apiError(503, "DB_UNAVAILABLE", "Database connection unavailable");
  }
  const sha = context.params.sha256.toLowerCase();
  const cert = await prisma.mrvCertificate.findUnique({
    where: { sha256: sha },
    include: {
      waterBody: {
        select: { id: true, name: true, type: true, state: true, district: { select: { name: true } } },
      },
      issuedByUser: { select: { name: true, role: true } },
    },
  });

  if (!cert) {
    return apiError(404, "CERTIFICATE_NOT_FOUND", "No MRV certificate matches this SHA-256 digest");
  }

  if (req.nextUrl.searchParams.get("download") === "pdf") {
    const absPath = path.resolve(process.cwd(), cert.pdfPath);
    const storageRoot = path.resolve(process.cwd(), "storage");
    const relPdf = path.relative(storageRoot, absPath);
    if (relPdf.startsWith("..") || path.isAbsolute(relPdf)) {
      return apiError(403, "FORBIDDEN_PATH", "Invalid certificate PDF path");
    }
    try {
      const pdfBytes = await fs.readFile(absPath);
      return new NextResponse(new Uint8Array(pdfBytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${cert.certificateNo}.pdf"`,
        },
      });
    } catch {
      return apiError(404, "PDF_NOT_FOUND", "Certificate PDF file not found on storage");
    }
  }

  const check = verifyCanonicalSha256(cert.canonicalPayloadJson, cert.sha256);

  return NextResponse.json({
    verified: check.valid,
    recomputedSha256: check.recomputedSha256,
    storedSha256: cert.sha256,
    certificate: {
      id: cert.id,
      certificateNo: cert.certificateNo,
      issuedAt: cert.issuedAt.toISOString(),
      issuedBy: cert.issuedByUser,
      waterBody: cert.waterBody,
      verificationUrl: cert.verificationUrl,
      canonicalPayloadJson: cert.canonicalPayloadJson,
    },
  });
}
