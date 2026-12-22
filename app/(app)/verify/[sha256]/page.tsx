"use client";

import { AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import { ErrorState } from "@/components/states/ErrorState";
import { Skeleton } from "@/components/states/Skeleton";

interface VerifyResponse {
  verified: boolean;
  recomputedSha256: string;
  storedSha256: string;
  certificate: {
    certificateNo: string;
    issuedAt: string;
    issuedBy: { name: string; role: string };
    waterBody: {
      id: string;
      name: string;
      type: string;
      state: string;
      district: { name: string };
    };
    canonicalPayloadJson: Record<string, unknown>;
  };
}

export default function VerifyCertificatePage({ params }: { params: { sha256: string } }) {
  const [data, setData] = useState<VerifyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/mrv/verify/${params.sha256}`, { cache: "no-store" });
        const json = (await res.json()) as VerifyResponse & { error?: { message?: string } };
        if (!res.ok) {
          setErrorMsg(json.error?.message ?? "Certificate verification failed.");
          return;
        }
        setData(json);
      } catch {
        setErrorMsg("Network error verifying certificate.");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [params.sha256]);

  if (loading) return <Skeleton className="h-96 w-full rounded-panel" />;
  if (errorMsg || !data) {
    return <ErrorState title="MRV Certificate Not Found" message={errorMsg ?? "Invalid SHA-256."} />;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="glass-dark rounded-panel p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4 border border-rechargeLime/35">
        <div className="flex items-start gap-3">
          {data.verified ? (
            <CheckCircle2 className="w-8 h-8 text-rechargeLime shrink-0" />
          ) : (
            <AlertTriangle className="w-8 h-8 text-critical shrink-0" />
          )}
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-aqua">
              PUBLIC MRV HASH VERIFICATION
            </span>
            <h1 className="font-display text-4xl uppercase leading-none mt-1">
              {data.verified ? "SHA-256 VERIFIED" : "HASH MISMATCH"}
            </h1>
            <p className="font-mono text-xs text-inkMuted mt-1">
              {data.certificate.certificateNo} • Issued{" "}
              {data.certificate.issuedAt.slice(0, 19).replace("T", " ")} UTC
            </p>
          </div>
        </div>

        <a
          href={`/api/mrv/verify/${data.storedSha256}?download=pdf`}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase px-5"
        >
          <Download className="w-4 h-4" />
          Download Official PDF
        </a>
      </div>

      <GlassCard variant="dark" className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
          <div className="rounded-control bg-abyss/70 border border-white/10 p-3">
            <span className="text-inkMuted block text-[10px]">Stored SHA-256</span>
            <span className="text-rechargeLime break-all">{data.storedSha256}</span>
          </div>
          <div className="rounded-control bg-abyss/70 border border-white/10 p-3">
            <span className="text-inkMuted block text-[10px]">Recomputed Canonical SHA-256</span>
            <span className="text-cyanEnergy break-all">{data.recomputedSha256}</span>
          </div>
        </div>

        <div>
          <h2 className="text-lg font-semibold mb-2">Canonical MRV Evidence Payload</h2>
          <pre className="rounded-control bg-[#1E2F2A] border border-[#B9D9CC]/40 p-4 text-xs font-mono text-[#DCEBDD] overflow-x-auto max-h-[460px]">
            {JSON.stringify(data.certificate.canonicalPayloadJson, null, 2)}
          </pre>
        </div>
      </GlassCard>
    </div>
  );
}
