"use client";

import { Award, Loader2, Play, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import { IndexChart, type ObservationPoint } from "@/components/monitor/IndexChart";
import { ErrorState } from "@/components/states/ErrorState";
import { formatNumber } from "@/lib/utils";

interface SceneRow extends ObservationPoint {
  id: string;
  mndwiMean: number | null;
  sampleCount: number;
  processingVersion: string;
}

interface MonitoringRunRow {
  id: string;
  baselineSceneId: string;
  currentSceneId: string;
  deltaNdwi: number;
  deltaNdvi: number;
  deltaWaterSpreadM2: number;
  estimatedRechargeDeltaM3Yr: number;
  alertsJson: Array<{ level: string; code: string; message: string }>;
  createdAt: string;
}

interface CertRow {
  id: string;
  certificateNo: string;
  sha256: string;
  issuedAt: string;
  verificationUrl: string;
}

interface MonitorResponse {
  waterBody: {
    id: string;
    name: string;
    type: string;
    state: string;
    districtName: string;
    areaM2: number;
    status: string;
  };
  observations: SceneRow[];
  monitoringRuns: MonitoringRunRow[];
  certificates: CertRow[];
}

export default function MonitorPage({ params }: { params: { id: string } }) {
  const [data, setData] = useState<MonitorResponse | null>(null);
  const [baselineSceneId, setBaselineSceneId] = useState("");
  const [currentSceneId, setCurrentSceneId] = useState("");
  const [runningMrv, setRunningMrv] = useState(false);
  const [issuingCert, setIssuingCert] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/waterbodies/${params.id}/monitor`, { cache: "no-store" });
      const json = (await res.json()) as MonitorResponse & { error?: { message?: string } };
      if (!res.ok) {
        setErrorMsg(json.error?.message ?? "Failed to load monitoring data.");
        return;
      }
      setData(json);
      if (json.observations.length >= 2) {
        setBaselineSceneId((prev) => prev || json.observations[0]!.sceneId);
        setCurrentSceneId(
          (prev) => prev || json.observations[json.observations.length - 1]!.sceneId
        );
      }
    } catch {
      setErrorMsg("Network error loading Sentinel monitoring state.");
    }
  }, [params.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleRunMrv() {
    setRunningMrv(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/monitor/${params.id}/run`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(baselineSceneId ? { baselineSceneId } : {}),
          ...(currentSceneId ? { currentSceneId } : {}),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        setErrorMsg(json.error?.message ?? `MRV computation failed (HTTP ${res.status}).`);
        return;
      }
      await loadData();
    } catch {
      setErrorMsg("Network error running Sentinel MRV analysis.");
    } finally {
      setRunningMrv(false);
    }
  }

  async function handleIssueCertificate(runId?: string) {
    setIssuingCert(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/mrv/certificate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          waterBodyId: params.id,
          ...(runId ? { monitoringRunId: runId } : {}),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        setErrorMsg(json.error?.message ?? `Failed to issue MRV certificate (HTTP ${res.status}).`);
        return;
      }
      await loadData();
    } catch {
      setErrorMsg("Network error issuing MRV certificate.");
    } finally {
      setIssuingCert(false);
    }
  }

  const latestRun = data?.monitoringRuns[0] ?? null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
            05 // SENTINEL-2 L2A MRV
          </span>
          <h1 className="font-display text-4xl sm:text-5xl uppercase leading-none mt-1">
            {data ? data.waterBody.name : "Satellite MRV Monitor"}
          </h1>
          {data ? (
            <p className="font-mono text-xs text-inkMuted mt-1">
              {data.waterBody.type} • {data.waterBody.districtName}, {data.waterBody.state}
            </p>
          ) : null}
        </div>
        <Link
          href={`/waterbody/${params.id}`}
          className="min-h-[44px] inline-flex items-center rounded-control border border-white/20 px-4 font-mono text-xs uppercase text-inkLight"
        >
          Back to Dossier
        </Link>
      </div>

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => void loadData()} /> : null}

      <GlassCard variant="dark" className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label htmlFor="m-base" className="block font-mono text-xs text-inkMuted mb-1">
              Baseline Scene (Pre-Restoration)
            </label>
            <select
              id="m-base"
              value={baselineSceneId}
              onChange={(e) => setBaselineSceneId(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
            >
              {data?.observations.map((o) => (
                <option key={o.sceneId} value={o.sceneId}>
                  {o.acquiredAt.slice(0, 10)} • {o.sceneId.slice(0, 22)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="m-curr" className="block font-mono text-xs text-inkMuted mb-1">
              Current Scene (Post-Restoration)
            </label>
            <select
              id="m-curr"
              value={currentSceneId}
              onChange={(e) => setCurrentSceneId(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
            >
              {data?.observations.map((o) => (
                <option key={o.sceneId} value={o.sceneId}>
                  {o.acquiredAt.slice(0, 10)} • {o.sceneId.slice(0, 22)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={runningMrv}
              onClick={() => void handleRunMrv()}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-control border border-cyanEnergy/45 bg-panel px-4 text-xs font-mono uppercase text-cyanEnergy"
            >
              {runningMrv ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              Run Sentinel MRV
            </button>
            <button
              type="button"
              disabled={issuingCert || !latestRun}
              onClick={() => void handleIssueCertificate(latestRun?.id)}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase px-4 disabled:opacity-50"
            >
              {issuingCert ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
              Issue MRV PDF
            </button>
          </div>
        </div>

        {latestRun ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 font-mono text-xs">
            <div className="rounded-control bg-abyss/70 border border-white/10 p-3">
              <span className="text-inkMuted block text-[10px]">Δ NDWI</span>
              <span className="text-lg font-semibold text-cyanEnergy tabular-metrics">
                {latestRun.deltaNdwi >= 0 ? "+" : ""}
                {latestRun.deltaNdwi.toFixed(4)}
              </span>
            </div>
            <div className="rounded-control bg-abyss/70 border border-white/10 p-3">
              <span className="text-inkMuted block text-[10px]">Δ NDVI</span>
              <span className="text-lg font-semibold text-inkLight tabular-metrics">
                {latestRun.deltaNdvi >= 0 ? "+" : ""}
                {latestRun.deltaNdvi.toFixed(4)}
              </span>
            </div>
            <div className="rounded-control bg-abyss/70 border border-white/10 p-3">
              <span className="text-inkMuted block text-[10px]">Δ Water Spread</span>
              <span className="text-lg font-semibold text-aqua tabular-metrics">
                {latestRun.deltaWaterSpreadM2 >= 0 ? "+" : ""}
                {formatNumber(latestRun.deltaWaterSpreadM2, 1)} m2
              </span>
            </div>
            <div className="rounded-control bg-abyss/70 border border-white/10 p-3">
              <span className="text-inkMuted block text-[10px]">Est. Δ Recharge</span>
              <span className="text-lg font-semibold text-rechargeLime tabular-metrics">
                {formatNumber(latestRun.estimatedRechargeDeltaM3Yr)} m3/yr
              </span>
            </div>
          </div>
        ) : null}
      </GlassCard>

      <GlassCard variant="dark" className="space-y-4">
        <h2 className="text-lg font-semibold">Sentinel-2 Observation History</h2>
        <IndexChart data={data?.observations ?? []} />

        {data && data.observations.length > 0 ? (
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 text-inkMuted">
                <tr>
                  <th className="py-2 pr-4">Scene ID</th>
                  <th className="py-2 pr-4">Acquired</th>
                  <th className="py-2 pr-4 text-right">Cloud %</th>
                  <th className="py-2 pr-4 text-right">NDWI</th>
                  <th className="py-2 pr-4 text-right">NDVI</th>
                  <th className="py-2 pr-4 text-right">Spread (m2)</th>
                  <th className="py-2 text-right">Pixels</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.observations.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2 pr-4 text-cyanEnergy">{o.sceneId}</td>
                    <td className="py-2 pr-4">{o.acquiredAt.slice(0, 10)}</td>
                    <td className="py-2 pr-4 text-right tabular-metrics">{o.cloudCoverPct.toFixed(1)}%</td>
                    <td className="py-2 pr-4 text-right tabular-metrics">{o.ndwiMean.toFixed(4)}</td>
                    <td className="py-2 pr-4 text-right tabular-metrics">{o.ndviMean.toFixed(4)}</td>
                    <td className="py-2 pr-4 text-right tabular-metrics">{formatNumber(o.waterSpreadM2, 1)}</td>
                    <td className="py-2 text-right tabular-metrics">{o.sampleCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </GlassCard>

      {data && data.certificates.length > 0 ? (
        <GlassCard variant="dark" className="space-y-3">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-rechargeLime" />
            Issued MRV Certificates
          </h2>
          <div className="space-y-2">
            {data.certificates.map((c) => (
              <div
                key={c.id}
                className="rounded-control bg-abyss/60 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
              >
                <div>
                  <p className="text-rechargeLime font-semibold">{c.certificateNo}</p>
                  <p className="text-inkMuted break-all">SHA-256: {c.sha256}</p>
                </div>
                <div className="flex gap-2">
                  <Link
                    href={`/verify/${c.sha256}`}
                    className="rounded-control bg-panel border border-cyanEnergy/40 px-3 py-1.5 text-cyanEnergy"
                  >
                    Verify Publicly
                  </Link>
                  <a
                    href={`/api/mrv/verify/${c.sha256}?download=pdf`}
                    className="rounded-control bg-rechargeLime text-darkText font-semibold px-3 py-1.5"
                  >
                    Download PDF
                  </a>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      ) : null}
    </div>
  );
}
