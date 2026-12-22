"use client";

import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CircularGauge } from "@/components/data/CircularGauge";
import { ScoreBars } from "@/components/data/ScoreBars";
import { GlassCard } from "@/components/glass/GlassCard";
import { ProvenanceBadge } from "@/components/glass/ProvenanceBadge";
import { IndexChart, type ObservationPoint } from "@/components/monitor/IndexChart";
import { StepwellBlueprintSVG } from "@/components/schematic/StepwellBlueprintSVG";
import { ErrorState } from "@/components/states/ErrorState";
import { Skeleton } from "@/components/states/Skeleton";
import { generateRestorationRecommendations } from "@/lib/hydro/recommender";
import { formatCompactInr, formatInr, formatNumber } from "@/lib/utils";

interface WaterBodyDetailResponse {
  waterBody: {
    id: string;
    osmId: string | null;
    source: string;
    sourceUrl: string;
    name: string;
    localName: string | null;
    type: string;
    state: string;
    district: { id: string; name: string; state: string };
    lat: number;
    lng: number;
    areaM2: number;
    catchmentAreaM2: number | null;
    elevationM: number | null;
    slopePct: number | null;
    soilSandPct: number | null;
    soilSiltPct: number | null;
    soilClayPct: number | null;
    soilHsg: string | null;
    soilTextureClass: string | null;
    rainfallMmYr: number | null;
    rainfallPeriodStart: string | null;
    rainfallPeriodEnd: string | null;
    groundwaterDepthPreM: number | null;
    encroachmentPct: number | null;
    siltationPct: number | null;
    structuralCondition: number | null;
    communityDependency: number | null;
    status: string;
    lastSentinelSceneId: string | null;
    lastSentinelDate: string | null;
    lastNdwi: number | null;
    lastNdvi: number | null;
    lastWaterSpreadM2: number | null;
    provenanceJson: Record<string, unknown>;
    missingFields: string[];
    enrichmentComplete: boolean;
    latestScore: {
      rechargeM3Yr: number;
      costInr: number;
      costPerM3Inr: number;
      rechargePotentialScore: number;
      costEfficiencyScore: number;
      feasibilityScore: number;
      communityScore: number;
      encroachmentRiskScore: number;
      compositeScore: number;
      rankInDistrict: number;
      formulaVersion: string;
      inputsHash: string;
      computedAt: string;
      explanationJson: {
        positiveDrivers: string[];
        riskFactors: string[];
        numericInputs: Record<string, number | string>;
        assumptionsUsed: Record<string, number>;
        costBreakdown: Array<{
          code: string;
          label: string;
          quantity: number;
          unit: string;
          rateInr: number;
          amountInr: number;
          sourceCitation: string;
          effectiveFrom: string;
        }>;
      };
    } | null;
    observations: ObservationPoint[];
    validations: Array<{
      id: string;
      validatorName: string;
      role: string;
      lat: number;
      lng: number;
      gpsAccuracyM: number;
      photoPath: string;
      photoSha256: string;
      encroachmentFlag: boolean;
      dependencyFlag: boolean;
      siltationObservedPct: number | null;
      notes: string;
      syncedAt: string;
    }>;
  };
}

export default function WaterBodyDetailPage({ params }: { params: { id: string } }) {
  const [data, setData] = useState<WaterBodyDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);

  // Field survey entry form for real missing parameters
  const [siltationPct, setSiltationPct] = useState("30");
  const [encroachmentPct, setEncroachmentPct] = useState("10");
  const [structuralCondition, setStructuralCondition] = useState("3");
  const [communityDependency, setCommunityDependency] = useState("4");
  const [groundwaterDepthPreM, setGroundwaterDepthPreM] = useState("");
  const [surveySource, setSurveySource] = useState("District Field Inspection");
  const [savingSurvey, setSavingSurvey] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/waterbodies/${params.id}`, { cache: "no-store" });
      const json = (await res.json()) as WaterBodyDetailResponse & {
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorMsg(json.error?.message ?? "Failed to load water body dossier.");
        return;
      }
      setData(json);
      if (json.waterBody.siltationPct !== null) setSiltationPct(String(json.waterBody.siltationPct));
      if (json.waterBody.encroachmentPct !== null) {
        setEncroachmentPct(String(json.waterBody.encroachmentPct));
      }
      if (json.waterBody.structuralCondition !== null) {
        setStructuralCondition(String(json.waterBody.structuralCondition));
      }
      if (json.waterBody.communityDependency !== null) {
        setCommunityDependency(String(json.waterBody.communityDependency));
      }
      if (json.waterBody.groundwaterDepthPreM !== null) {
        setGroundwaterDepthPreM(String(json.waterBody.groundwaterDepthPreM));
      }
    } catch {
      setErrorMsg("Network error fetching site dossier.");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleReEnrich() {
    setEnriching(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/waterbodies/${params.id}/enrich`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setErrorMsg(j.error?.message ?? `Enrichment failed (HTTP ${res.status}).`);
        return;
      }
      await loadDetail();
      setStatusMsg("Refreshed external climate, soil, D8 catchment, and Sentinel-2 layers.");
    } catch {
      setErrorMsg("Network error refreshing external hydrology & satellite layers.");
    } finally {
      setEnriching(false);
    }
  }

  async function handleSurveySubmit(e: FormEvent) {
    e.preventDefault();
    setSavingSurvey(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const body = {
        siltationPct: Number(siltationPct),
        encroachmentPct: Number(encroachmentPct),
        structuralCondition: Number(structuralCondition),
        communityDependency: Number(communityDependency),
        ...(groundwaterDepthPreM.trim() !== ""
          ? { groundwaterDepthPreM: Number(groundwaterDepthPreM) }
          : {}),
        source: surveySource,
      };
      const res = await fetch(`/api/waterbodies/${params.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setErrorMsg(j.error?.message ?? `Failed to record survey measurements (HTTP ${res.status}).`);
        return;
      }
      await loadDetail();
      setStatusMsg("Field survey measurements saved and hydrological score recomputed.");
    } catch {
      setErrorMsg("Network error saving survey measurements.");
    } finally {
      setSavingSurvey(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-56 w-full rounded-panel" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-72 lg:col-span-2" />
        </div>
      </div>
    );
  }

  if (!data) {
    return <ErrorState message={errorMsg ?? "Water body not found."} onRetry={() => void loadDetail()} />;
  }

  const w = data.waterBody;
  const score = w.latestScore;
  const provErrors = (w.provenanceJson.enrichmentErrors as Array<{ provider: string; message: string }> | undefined) ?? [];
  const recommender = generateRestorationRecommendations({
    type: w.type,
    areaM2: w.areaM2,
    slopePct: w.slopePct,
    siltationPct: w.siltationPct,
    encroachmentPct: w.encroachmentPct,
    structuralCondition: w.structuralCondition,
    communityDependency: w.communityDependency,
    soilHsg: w.soilHsg,
    rainfallMmYr: w.rainfallMmYr,
  });

  const verifiedPhoto = w.validations[0]?.photoPath ?? null;
  const hasRealThumb = Boolean(verifiedPhoto) || Boolean(w.lastSentinelSceneId) || w.areaM2 > 0 || w.catchmentAreaM2 !== null;

  return (
    <div className="space-y-8 min-w-0">
      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => void loadDetail()} /> : null}
      {statusMsg ? (
        <div
          role="status"
          className="glass-dark rounded-card p-4 border border-[#398B78]/45 text-xs font-mono text-[#276B5B] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      ) : null}

      {/* Header Banner */}
      <div className="glass-dark rounded-panel overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-4 relative aspect-[16/10] lg:aspect-auto min-h-[220px] bg-[#1E2F2A]">
          {hasRealThumb && !thumbFailed ? (
            <img
              src={verifiedPhoto ?? `/api/waterbodies/${w.id}/thumbnail`}
              alt={`${w.name} ${verifiedPhoto ? "field validation photograph" : "coordinate satellite imagery"}`}
              onError={() => setThumbFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-[#DCEBDD] gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#E9B94D]">
                PENDING / NO SATELLITE IMAGERY
              </span>
              <span className="text-xs text-[#B9D9CC]">
                Re-enrich or upload a field validation photograph to populate coordinate imagery.
              </span>
            </div>
          )}
          <span className="absolute top-4 left-4 rounded-full bg-[#1E2F2A]/90 border border-[#B9D9CC]/40 px-3 py-1 font-mono text-xs text-[#E9B94D]">
            {w.type} • {w.status}
          </span>
        </div>

        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs text-aqua uppercase tracking-widest">
                {w.district.name}, {w.state}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl uppercase leading-none mt-1">
                {w.name}
              </h1>
              {w.localName ? <p className="text-sm text-inkMuted mt-1">{w.localName}</p> : null}
              <p className="font-mono text-xs text-inkMuted tabular-metrics mt-2 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-cyanEnergy" />
                  {w.lat.toFixed(5)}, {w.lng.toFixed(5)}
                </span>
                <a
                  href={w.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyanEnergy hover:underline"
                >
                  Source ({w.osmId ?? w.source}) <ExternalLink className="w-3 h-3" />
                </a>
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={enriching}
                onClick={() => void handleReEnrich()}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-control border border-cyanEnergy/45 bg-panel px-4 text-xs font-mono uppercase text-cyanEnergy hover:bg-teal disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${enriching ? "animate-spin" : ""}`} />
                {enriching ? "Enriching..." : "Re-Enrich Real Data"}
              </button>
              <Link
                href={`/monitor/${w.id}`}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase px-4"
              >
                <Activity className="w-3.5 h-3.5" />
                Sentinel MRV
              </Link>
              <Link
                href={`/validate?waterBodyId=${w.id}`}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-control border border-white/20 px-4 text-xs font-mono uppercase text-inkLight"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-rechargeLime" />
                Field Validate
              </Link>
            </div>
          </div>

          {provErrors.length > 0 ? (
            <div className="rounded-control border border-amber/35 bg-amber/10 p-3 text-xs font-mono text-amber space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" /> External Provider Notices:
              </p>
              {provErrors.map((pe, idx) => (
                <p key={idx}>
                  {pe.provider}: {pe.message}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Scoring + CAD Schematic Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <GlassCard variant="dark" className="lg:col-span-4 flex flex-col items-center justify-between gap-4">
          <div className="w-full flex items-center justify-between">
            <span className="font-mono text-xs uppercase text-aqua">Composite Score</span>
            {score ? (
              <span className="font-mono text-xs text-rechargeLime">
                Rank #{score.rankInDistrict} in District
              </span>
            ) : null}
          </div>

          <CircularGauge
            value={score?.compositeScore ?? null}
            label="PRIORITY"
            sublabel={score ? score.formulaVersion : "Survey Required"}
          />

          {score ? (
            <div className="w-full grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs font-mono">
              <div>
                <span className="text-inkMuted block text-[10px]">Cost / m3</span>
                <span className="text-cyanEnergy text-base font-semibold tabular-metrics">
                  ₹{score.costPerM3Inr.toFixed(1)}
                </span>
              </div>
              <div>
                <span className="text-inkMuted block text-[10px]">Est. Recharge</span>
                <span className="text-rechargeLime text-base font-semibold tabular-metrics">
                  {formatNumber(score.rechargeM3Yr)} m3/yr
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs font-mono text-amber text-center">
              Site excluded from ranking until missing field inputs are supplied below.
            </p>
          )}
        </GlassCard>

        <GlassCard variant="dark" className="lg:col-span-4 space-y-4">
          <h2 className="text-lg font-semibold">Weighted Sub-Scores (0-100)</h2>
          {score ? (
            <ScoreBars
              items={[
                { label: "Recharge Potential", value: score.rechargePotentialScore, weightLabel: "30%", tone: "lime" },
                { label: "Cost Efficiency", value: score.costEfficiencyScore, weightLabel: "25%", tone: "cyan" },
                { label: "Physical Feasibility", value: score.feasibilityScore, weightLabel: "15%", tone: "cyan" },
                { label: "Community Dependency", value: score.communityScore, weightLabel: "15%", tone: "lime" },
                {
                  label: "Encroachment Resilience",
                  value: 100 - score.encroachmentRiskScore,
                  weightLabel: "15%",
                  tone: score.encroachmentRiskScore > 40 ? "amber" : "cyan",
                },
              ]}
            />
          ) : (
            <div className="space-y-2 text-xs font-mono text-inkMuted">
              <p className="text-amber">Missing required real inputs:</p>
              <ul className="list-disc pl-4 space-y-1">
                {w.missingFields.map((mf) => (
                  <li key={mf}>{mf}</li>
                ))}
              </ul>
            </div>
          )}
        </GlassCard>

        <GlassCard variant="dark" className="lg:col-span-4 space-y-4">
          <div className="relative h-44 w-full rounded-control overflow-hidden border border-white/15">
            <img
              src="/media/satellite-terrain.jpg"
              alt="Watershed satellite relief"
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(4,21,27,0.18) 0%, rgba(4,21,27,0.88) 100%)",
              }}
            />
            <div className="absolute top-3 left-3 rounded-full bg-abyss/80 border border-white/15 px-2.5 py-0.5 font-mono text-[10px] text-aqua uppercase">
              D8 WATERSHED TERRAIN
            </div>
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between font-mono text-[11px] text-inkLight tabular-metrics">
              <span>
                {w.catchmentAreaM2
                  ? `Catchment ${(w.catchmentAreaM2 / 10000).toFixed(2)} ha`
                  : "Catchment D8"}
              </span>
              <span>
                {w.elevationM !== null ? `${w.elevationM.toFixed(1)}m ASL` : ""}
                {w.slopePct !== null ? ` • ${w.slopePct.toFixed(1)}% slope` : ""}
              </span>
            </div>
          </div>
          {score ? (
            <div className="space-y-2 text-xs">
              <p className="font-mono uppercase text-aqua text-[11px]">Top Drivers</p>
              <ul className="space-y-1 text-inkMuted">
                {score.explanationJson.positiveDrivers.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
              <p className="font-mono uppercase text-amber text-[11px] pt-1">Key Risks</p>
              <ul className="space-y-1 text-inkMuted">
                {score.explanationJson.riskFactors.map((r, i) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            </div>
          ) : (
            <StepwellBlueprintSVG
              areaM2={w.areaM2}
              catchmentAreaM2={w.catchmentAreaM2}
              elevationM={w.elevationM}
              slopePct={w.slopePct}
              typeLabel={w.type}
            />
          )}
        </GlassCard>
      </div>

      {/* Physical Facts Grid */}
      <GlassCard variant="dark" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Verified Hydrological & Remote-Sensing Baseline</h2>
          <ProvenanceBadge
            source="MULTI-PROVIDER"
            timestamp={(w.provenanceJson.lastEnrichedAt as string | undefined) ?? null}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono">
          {[
            { k: "Surface Area", v: `${(w.areaM2 / 10000).toFixed(3)} ha (${formatNumber(w.areaM2)} m2)` },
            { k: "D8 Catchment", v: w.catchmentAreaM2 ? `${(w.catchmentAreaM2 / 10000).toFixed(2)} ha` : "Pending DEM" },
            { k: "Elevation / Slope", v: w.elevationM !== null ? `${w.elevationM.toFixed(1)}m / ${w.slopePct?.toFixed(2) ?? "—"}%` : "Pending DEM" },
            { k: "Soil & HSG", v: w.soilHsg ? `HSG ${w.soilHsg} (${w.soilTextureClass})` : "Pending SoilGrids" },
            { k: "Mean Rainfall", v: w.rainfallMmYr !== null ? `${w.rainfallMmYr.toFixed(1)} mm/yr` : "Pending NASA POWER" },
            {
              k: "Latest Sentinel NDWI",
              v: w.lastNdwi !== null ? `${w.lastNdwi.toFixed(4)} (${w.lastSentinelDate?.slice(0, 10) ?? ""})` : "No Scene Yet",
            },
          ].map((cell) => (
            <div key={cell.k} className="rounded-control bg-abyss/60 border border-white/10 p-3">
              <span className="block text-[10px] text-inkMuted uppercase">{cell.k}</span>
              <span className="text-inkLight font-semibold mt-1 block tabular-metrics">{cell.v}</span>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Survey Measurement Input Form (Completes Real Field Parameters) */}
      <GlassCard variant="dark" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-rechargeLime" />
              Field Survey Measurements (No Silent Defaults)
            </h2>
            <p className="text-xs text-inkMuted">
              Record observed siltation, encroachment, structural condition (1-5), and community
              dependency (1-5) to unlock cohort scoring and budget optimisation.
            </p>
          </div>
        </div>

        <form onSubmit={handleSurveySubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label htmlFor="s-silt" className="block font-mono text-[11px] text-inkMuted mb-1">
              Siltation %
            </label>
            <input
              id="s-silt"
              type="number"
              min={0}
              max={95}
              step="0.5"
              value={siltationPct}
              onChange={(e) => setSiltationPct(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="s-enc" className="block font-mono text-[11px] text-inkMuted mb-1">
              Encroachment %
            </label>
            <input
              id="s-enc"
              type="number"
              min={0}
              max={95}
              step="0.5"
              value={encroachmentPct}
              onChange={(e) => setEncroachmentPct(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="s-cond" className="block font-mono text-[11px] text-inkMuted mb-1">
              Condition (1-5)
            </label>
            <input
              id="s-cond"
              type="number"
              min={1}
              max={5}
              value={structuralCondition}
              onChange={(e) => setStructuralCondition(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="s-dep" className="block font-mono text-[11px] text-inkMuted mb-1">
              Dependency (1-5)
            </label>
            <input
              id="s-dep"
              type="number"
              min={1}
              max={5}
              value={communityDependency}
              onChange={(e) => setCommunityDependency(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="s-src" className="block font-mono text-[11px] text-inkMuted mb-1">
              Survey Source
            </label>
            <input
              id="s-src"
              value={surveySource}
              onChange={(e) => setSurveySource(e.target.value)}
              required
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={savingSurvey}
            className="min-h-[44px] rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase px-4 hover:bg-limeDeep disabled:opacity-50"
          >
            {savingSurvey ? "Saving..." : "Save & Score"}
          </button>
        </form>
      </GlassCard>

      {/* Itemized Unit Rate Cost Breakdown */}
      {score ? (
        <GlassCard variant="dark" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Itemized Restoration Cost Breakdown</h2>
            <span className="font-mono text-sm text-rechargeLime tabular-metrics">
              Total (Rounded): {formatCompactInr(score.costInr)} ({formatInr(score.costInr)})
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 font-mono text-inkMuted">
                <tr>
                  <th className="py-2 pr-4">Line Item</th>
                  <th className="py-2 pr-4 text-right">Qty</th>
                  <th className="py-2 pr-4 text-right">Rate (INR)</th>
                  <th className="py-2 pr-4 text-right">Amount (INR)</th>
                  <th className="py-2">Rate Source Citation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {score.explanationJson.costBreakdown.map((line) => (
                  <tr key={line.code}>
                    <td className="py-2.5 pr-4 font-medium">{line.label}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-metrics">
                      {line.quantity} {line.unit}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-metrics">
                      {formatInr(line.rateInr)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-metrics text-aqua">
                      {formatInr(line.amountInr)}
                    </td>
                    <td className="py-2.5 text-inkMuted">{line.sourceCitation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      ) : null}

      {/* Explainable AI Restoration Recommendations */}
      <GlassCard variant="dark" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Explainable Restoration Recommendations</h2>
          <span className="rounded-full bg-amber/15 border border-amber/35 px-3 py-0.5 font-mono text-[10px] text-amber">
            {recommender.modeledEstimateLabel}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recommender.interventions.map((rec) => (
            <div key={rec.code} className="rounded-control bg-abyss/60 border border-white/10 p-4 space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-aqua">{rec.code}</span>
                <span className={rec.priority === "HIGH" ? "text-rechargeLime font-bold" : "text-inkMuted"}>
                  {rec.priority} PRIORITY
                </span>
              </div>
              <h3 className="text-sm font-semibold text-inkLight">{rec.title}</h3>
              <p className="text-xs text-inkMuted">{rec.reasoning}</p>
              <p className="font-mono text-[11px] text-cyanEnergy">{rec.estimatedImpactNote}</p>
              <p className="font-mono text-[10px] text-inkMuted">Schedule: {rec.maintenanceCadence}</p>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Monitoring Chart + Validations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <GlassCard variant="dark" className="lg:col-span-7 space-y-3">
          <h2 className="text-lg font-semibold">Sentinel-2 L2A Time Series</h2>
          <IndexChart data={w.observations} />
        </GlassCard>

        <GlassCard variant="dark" className="lg:col-span-5 space-y-3">
          <h2 className="text-lg font-semibold">Community Validations ({w.validations.length})</h2>
          {w.validations.length === 0 ? (
            <p className="text-xs font-mono text-inkMuted">No field validations recorded yet.</p>
          ) : (
            <div className="space-y-3 max-h-[270px] overflow-y-auto pr-1">
              {w.validations.map((v) => (
                <div key={v.id} className="rounded-control bg-abyss/60 border border-white/10 p-3 flex gap-3">
                  <img
                    src={v.photoPath}
                    alt={`Validation by ${v.validatorName}`}
                    className="w-14 h-14 rounded-control object-cover shrink-0"
                  />
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-inkLight">
                      {v.validatorName} <span className="font-mono text-aqua">({v.role})</span>
                    </p>
                    <p className="text-inkMuted line-clamp-2 mt-0.5">{v.notes}</p>
                    <p className="font-mono text-[10px] text-inkMuted mt-1">
                      SHA-256: {v.photoSha256.slice(0, 12)}…
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
