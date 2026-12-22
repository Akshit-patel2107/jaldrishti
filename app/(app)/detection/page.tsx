"use client";

import { ExternalLink, Loader2, MapPin, Play, Radar, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import { ProvenanceBadge } from "@/components/glass/ProvenanceBadge";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { formatNumber } from "@/lib/utils";

interface ResolvedDistrict {
  id: string;
  name: string;
  state: string;
  slug: string;
  centroidLat: number;
  centroidLng: number;
  bbox: { south: number; north: number; west: number; east: number };
  hasPolygonBoundary: boolean;
}

interface DetectionJobRow {
  id: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "PARTIAL";
  stage: string;
  progressJson: Record<string, unknown>;
  statsJson: Record<string, unknown> | null;
  errorText: string | null;
  createdAt: string;
  finishedAt: string | null;
}

interface WaterBodyRow {
  id: string;
  osmId: string | null;
  sourceUrl: string;
  name: string;
  type: string;
  districtName: string;
  state: string;
  areaM2: number;
  rainfallMmYr: number | null;
  soilHsg: string | null;
  catchmentAreaM2: number | null;
  status: string;
  enrichmentComplete: boolean;
  missingFields: string[];
}

export default function DetectionPage() {
  const [districtInput, setDistrictInput] = useState("Alwar");
  const [stateInput, setStateInput] = useState("Rajasthan");
  const [maxStructures, setMaxStructures] = useState(150);
  const [autoEnrichLimit, setAutoEnrichLimit] = useState(8);

  const [resolved, setResolved] = useState<ResolvedDistrict | null>(null);
  const [resolveProvenance, setResolveProvenance] = useState<{
    url: string;
    fetchedAt: string;
    cached: boolean;
  } | null>(null);
  const [resolving, setResolving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<DetectionJobRow | null>(null);
  const [recentJobs, setRecentJobs] = useState<DetectionJobRow[]>([]);
  const [sites, setSites] = useState<WaterBodyRow[]>([]);
  const [enrichingId, setEnrichingId] = useState<string | null>(null);
  const [operatorUser, setOperatorUser] = useState<{
    name: string;
    role: string;
    email: string;
  } | null>(null);
  const [quickSigningIn, setQuickSigningIn] = useState(false);

  function authHeaders(): HeadersInit {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (typeof window !== "undefined") {
      const tok = window.localStorage.getItem("jaldrishti_auth_token");
      if (tok) headers.Authorization = `Bearer ${tok}`;
    }
    return headers;
  }

  const loadJobsAndSites = useCallback(async (signal?: AbortSignal) => {
    try {
      const tok =
        typeof window !== "undefined" ? window.localStorage.getItem("jaldrishti_auth_token") : null;
      const reqInit: RequestInit = {
        cache: "no-store",
        credentials: "include",
        ...(signal ? { signal } : {}),
        ...(tok ? { headers: { Authorization: `Bearer ${tok}` } } : {}),
      };
      const [jobsRes, sitesRes, meRes] = await Promise.all([
        fetch("/api/jobs/scan", reqInit),
        fetch("/api/waterbodies?pageSize=25", reqInit),
        fetch("/api/auth/me", reqInit),
      ]);
      if (signal?.aborted) return;
      if (jobsRes.ok) {
        const j = (await jobsRes.json()) as { jobs: DetectionJobRow[] };
        setRecentJobs(j.jobs ?? []);
      }
      if (sitesRes.ok) {
        const s = (await sitesRes.json()) as { items: WaterBodyRow[] };
        setSites(s.items ?? []);
      }
      if (meRes.ok) {
        const m = (await meRes.json()) as { user?: { name: string; role: string; email: string } };
        setOperatorUser(m.user ?? null);
      } else {
        setOperatorUser(null);
      }
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === "AbortError")) return;
      console.warn("[/detection] Non-fatal initial refresh:", err);
    }
  }, []);

  async function handleQuickOperatorSession() {
    setQuickSigningIn(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/quick-login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "ADMIN" }),
      });
      const json = (await res.json()) as {
        user?: { name: string; role: string; email: string };
        token?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorMsg(json.error?.message ?? `Quick sign-in failed (HTTP ${res.status}).`);
        return;
      }
      if (json.token && typeof window !== "undefined") {
        window.localStorage.setItem("jaldrishti_auth_token", json.token);
      }
      setOperatorUser(json.user ?? null);
      await loadJobsAndSites();
    } catch (err) {
      console.error("[/detection] Quick sign-in failed:", err);
      setErrorMsg("Network error creating local operator session.");
    } finally {
      setQuickSigningIn(false);
    }
  }

  useEffect(() => {
    const ac = new AbortController();
    void loadJobsAndSites(ac.signal);
    return () => ac.abort();
  }, [loadJobsAndSites]);

  useEffect(() => {
    if (!activeJobId) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/jobs/${activeJobId}`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { job: DetectionJobRow };
        if (cancelled) return;
        setActiveJob(json.job);
        if (
          json.job.status === "SUCCEEDED" ||
          json.job.status === "FAILED" ||
          json.job.status === "PARTIAL"
        ) {
          void loadJobsAndSites();
          return;
        }
      } catch {
        // retry on next tick
      }
    };
    void poll();
    const id = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [activeJobId, loadJobsAndSites]);

  async function handleResolve(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResolving(true);
    try {
      const res = await fetch("/api/districts/resolve", {
        method: "POST",
        credentials: "include",
        headers: authHeaders(),
        body: JSON.stringify({ district: districtInput, state: stateInput }),
      });
      const json = (await res.json()) as {
        district?: ResolvedDistrict;
        provenance?: { url: string; fetchedAt: string; cached: boolean };
        error?: { message?: string };
      };
      if (!res.ok || !json.district) {
        console.error("[/detection] Resolve failed:", res.status, json);
        setErrorMsg(
          json.error?.message ?? `District boundary lookup failed (HTTP ${res.status}).`
        );
        return;
      }
      setResolved(json.district);
      setResolveProvenance(json.provenance ?? null);
    } catch {
      setErrorMsg("Network error resolving district via Nominatim.");
    } finally {
      setResolving(false);
    }
  }

  async function handleStartScan() {
    setErrorMsg(null);
    setScanning(true);
    try {
      const payload = resolved
        ? {
            districtId: resolved.id,
            maxStructures,
            autoEnrichLimit,
          }
        : {
            district: districtInput,
            state: stateInput,
            maxStructures,
            autoEnrichLimit,
          };

      const res = await fetch("/api/jobs/scan", {
        method: "POST",
        credentials: "include",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { jobId?: string; error?: { message?: string } };
      if (!res.ok || !json.jobId) {
        console.error("[/detection] Scan start failed:", res.status, json);
        setErrorMsg(json.error?.message ?? `Failed to queue detection job (HTTP ${res.status}).`);
        return;
      }
      setActiveJobId(json.jobId);
    } catch {
      setErrorMsg("Network error starting Overpass scan.");
    } finally {
      setScanning(false);
    }
  }

  async function handleEnrichSite(id: string) {
    setEnrichingId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/waterbodies/${id}/enrich`, {
        method: "POST",
        credentials: "include",
        headers: authHeaders(),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: { message?: string } };
        setErrorMsg(j.error?.message ?? "Failed to enrich water body.");
      }
      await loadJobsAndSites();
    } finally {
      setEnrichingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
            01 // REAL GEOSPATIAL INGESTION
          </span>
          <h1 className="font-display text-5xl sm:text-6xl uppercase leading-none mt-1">
            District Detection & Enrichment
          </h1>
          <p className="text-sm text-inkMuted mt-2 max-w-2xl">
            Resolve Indian administrative boundaries via OpenStreetMap Nominatim, query traditional
            water bodies from Overpass API, and enrich each site with NASA POWER, ISRIC SoilGrids,
            AWS Terrarium D8 catchments, and Sentinel-2 L2A COGs.
          </p>
        </div>

        <div className="shrink-0">
          {operatorUser ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-rechargeLime/40 bg-panel/80 px-4 py-2 font-mono text-xs text-rechargeLime">
              <span>{operatorUser.role}</span>
              <span className="text-inkLight">• {operatorUser.email}</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={quickSigningIn}
              onClick={() => void handleQuickOperatorSession()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-rechargeLime text-darkText px-4 font-mono text-xs font-semibold hover:bg-limeDeep disabled:opacity-60"
            >
              {quickSigningIn ? "Activating session..." : "Quick Sign In (Local Admin)"}
            </button>
          )}
        </div>
      </div>

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => setErrorMsg(null)} /> : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Boundary Resolver & Scan Controls */}
        <GlassCard variant="dark" className="lg:col-span-5 space-y-5">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Radar className="w-5 h-5 text-rechargeLime" aria-hidden="true" />
            1. Resolve District & Launch Overpass Scan
          </h2>

          <form onSubmit={handleResolve} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="district-input"
                  className="block font-mono text-xs uppercase text-inkMuted mb-1"
                >
                  District
                </label>
                <input
                  id="district-input"
                  value={districtInput}
                  onChange={(e) => setDistrictInput(e.target.value)}
                  required
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm text-inkLight"
                />
              </div>
              <div>
                <label
                  htmlFor="state-input"
                  className="block font-mono text-xs uppercase text-inkMuted mb-1"
                >
                  State
                </label>
                <input
                  id="state-input"
                  value={stateInput}
                  onChange={(e) => setStateInput(e.target.value)}
                  required
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm text-inkLight"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="max-structures"
                  className="block font-mono text-xs uppercase text-inkMuted mb-1"
                >
                  Max Structures
                </label>
                <input
                  id="max-structures"
                  type="number"
                  min={1}
                  max={2000}
                  value={maxStructures}
                  onChange={(e) => setMaxStructures(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm font-mono text-inkLight"
                />
              </div>
              <div>
                <label
                  htmlFor="auto-enrich"
                  className="block font-mono text-xs uppercase text-inkMuted mb-1"
                >
                  Auto-Enrich Sites
                </label>
                <input
                  id="auto-enrich"
                  type="number"
                  min={0}
                  max={50}
                  value={autoEnrichLimit}
                  onChange={(e) => setAutoEnrichLimit(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm font-mono text-inkLight"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="submit"
                disabled={resolving}
                className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-control border border-cyanEnergy/45 bg-panel/80 px-4 text-xs font-mono uppercase tracking-wider text-cyanEnergy hover:bg-panel disabled:opacity-60"
              >
                {resolving ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
                Resolve Boundary
              </button>
              <button
                type="button"
                disabled={scanning}
                onClick={() => void handleStartScan()}
                className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase tracking-wider px-4 hover:bg-limeDeep disabled:opacity-60"
              >
                {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Scan Real Structures & Enrich
              </button>
            </div>
          </form>

          {resolved ? (
            <div className="rounded-control bg-abyss/70 border border-white/10 p-4 space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between">
                <span className="text-rechargeLime font-semibold">
                  {resolved.name}, {resolved.state}
                </span>
                <span>{resolved.hasPolygonBoundary ? "MultiPolygon" : "BBox"}</span>
              </div>
              <p className="text-inkMuted tabular-metrics">
                Centroid: {resolved.centroidLat.toFixed(4)}, {resolved.centroidLng.toFixed(4)}
              </p>
              <p className="text-inkMuted tabular-metrics">
                BBox: [{resolved.bbox.south.toFixed(3)}, {resolved.bbox.west.toFixed(3)}] → [
                {resolved.bbox.north.toFixed(3)}, {resolved.bbox.east.toFixed(3)}]
              </p>
              {resolveProvenance ? (
                <ProvenanceBadge
                  source="NOMINATIM"
                  timestamp={resolveProvenance.fetchedAt}
                  cached={resolveProvenance.cached}
                  detailUrl={resolveProvenance.url}
                />
              ) : null}
            </div>
          ) : null}
        </GlassCard>

        {/* Right: Real Job Progress Timeline */}
        <GlassCard variant="dark" className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">2. Live Ingestion & Enrichment Job Status</h2>
            <button
              type="button"
              onClick={() => void loadJobsAndSites()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-control border border-white/15 px-3 text-xs font-mono text-inkMuted hover:text-inkLight"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Refresh
            </button>
          </div>

          {activeJob ? (
            <div className="rounded-control bg-abyss/80 border border-cyanEnergy/35 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-cyanEnergy">JOB {activeJob.id}</span>
                <span className="rounded-full px-2.5 py-0.5 font-mono text-[11px] bg-panel border border-white/15 text-rechargeLime">
                  {activeJob.status} • {activeJob.stage}
                </span>
              </div>
              <pre className="text-xs font-mono text-inkMuted overflow-x-auto bg-black/30 p-3 rounded-control">
                {JSON.stringify(activeJob.statsJson ?? activeJob.progressJson, null, 2)}
              </pre>
              {activeJob.errorText ? (
                <p className="text-xs font-mono text-critical">{activeJob.errorText}</p>
              ) : null}
            </div>
          ) : null}

          {recentJobs.length === 0 ? (
            <EmptyState
              title="No detection jobs executed yet"
              description="Resolve a district above and click Scan Real Structures & Enrich to ingest live structures from OpenStreetMap Overpass."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="border-b border-white/10 text-inkMuted">
                  <tr>
                    <th className="py-2 pr-3">Job ID</th>
                    <th className="py-2 pr-3">Stage</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Stats</th>
                    <th className="py-2">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {recentJobs.slice(0, 5).map((j) => {
                    const stats = (j.statsJson ?? j.progressJson) as Record<string, unknown>;
                    return (
                      <tr key={j.id} className="hover:bg-white/5">
                        <td className="py-2.5 pr-3 text-cyanEnergy">
                          <button
                            type="button"
                            onClick={() => setActiveJobId(j.id)}
                            className="hover:underline"
                          >
                            {j.id.slice(0, 10)}…
                          </button>
                        </td>
                        <td className="py-2.5 pr-3">{j.stage}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={
                              j.status === "SUCCEEDED"
                                ? "text-success"
                                : j.status === "FAILED"
                                  ? "text-critical"
                                  : "text-amber"
                            }
                          >
                            {j.status}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-inkMuted">
                          {stats.persistedCount !== undefined
                            ? `${String(stats.persistedCount)} sites / ${String(stats.enrichedCount ?? 0)} enriched`
                            : "—"}
                        </td>
                        <td className="py-2.5 text-inkMuted tabular-metrics">
                          {j.createdAt.slice(0, 16).replace("T", " ")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>
      </div>

      {/* Ingested Real Structures Table */}
      <GlassCard variant="dark" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Ingested Traditional Water Bodies</h2>
          <Link href="/map" className="font-mono text-xs text-cyanEnergy hover:underline">
            View All on Map Explorer →
          </Link>
        </div>

        {sites.length === 0 ? (
          <EmptyState
            title="No structures ingested yet"
            description="Run a district scan above to persist real structures from OpenStreetMap Overpass."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 font-mono text-inkMuted uppercase">
                <tr>
                  <th className="py-3 pr-4">Structure</th>
                  <th className="py-3 pr-4">Type</th>
                  <th className="py-3 pr-4">District</th>
                  <th className="py-3 pr-4 text-right">Area (m2)</th>
                  <th className="py-3 pr-4 text-right">Rain (mm/yr)</th>
                  <th className="py-3 pr-4">HSG</th>
                  <th className="py-3 pr-4">Missing Inputs</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {sites.map((s) => (
                  <tr key={s.id} className="hover:bg-white/5">
                    <td className="py-3 pr-4">
                      <Link
                        href={`/waterbody/${s.id}`}
                        className="font-semibold text-inkLight hover:text-cyanEnergy"
                      >
                        {s.name}
                      </Link>
                      <a
                        href={s.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 inline-flex items-center text-[11px] font-mono text-inkMuted hover:text-aqua"
                      >
                        OSM <ExternalLink className="w-3 h-3 ml-0.5" />
                      </a>
                    </td>
                    <td className="py-3 pr-4 font-mono text-aqua">{s.type}</td>
                    <td className="py-3 pr-4 text-inkMuted">
                      {s.districtName}, {s.state}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-metrics">
                      {formatNumber(s.areaM2)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-metrics">
                      {s.rainfallMmYr !== null ? s.rainfallMmYr.toFixed(0) : "—"}
                    </td>
                    <td className="py-3 pr-4 font-mono">{s.soilHsg ?? "—"}</td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-amber">
                      {s.enrichmentComplete
                        ? "Complete"
                        : `${s.missingFields.length} survey/input missing`}
                    </td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={enrichingId === s.id}
                        onClick={() => void handleEnrichSite(s.id)}
                        className="rounded-control border border-white/15 px-2.5 py-1.5 font-mono text-[11px] text-cyanEnergy hover:border-cyanEnergy disabled:opacity-50"
                      >
                        {enrichingId === s.id ? "Enriching..." : "Enrich"}
                      </button>
                      <Link
                        href={`/waterbody/${s.id}`}
                        className="inline-block rounded-control bg-panel px-2.5 py-1.5 font-mono text-[11px] text-inkLight hover:bg-teal"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
