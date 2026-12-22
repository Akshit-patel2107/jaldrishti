"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CheckCircle2, Clock, Compass, Layers, MapPin, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Reveal } from "@/components/hero/Reveal";
import type { MapWaterBodyItem } from "@/components/map/MapExplorer";
import { formatCompactInr, formatNumber } from "@/lib/utils";

export interface HomepageWaterBodyItem extends MapWaterBodyItem {
  catchmentAreaM2?: number | null;
  slopePct?: number | null;
  soilTextureClass?: string | null;
  lastNdvi?: number | null;
  enrichmentComplete?: boolean;
  latestScore: (NonNullable<MapWaterBodyItem["latestScore"]> & { rankInDistrict?: number | null }) | null;
}

interface WorkedCaseData {
  id: string;
  isIllustrativeFallback: boolean;
  name: string;
  osmId: string;
  sourceUrl: string | null;
  type: string;
  districtName: string;
  state: string;
  lat: number;
  lng: number;
  catchmentAreaM2: number | null;
  areaM2: number;
  elevationM: number | null;
  slopePct: number | null;
  rainfallMmYr: number | null;
  soilHsg: string | null;
  soilTextureClass: string | null;
  siltationPct: number | null;
  encroachmentPct: number | null;
  downstreamCount: number;
  lastSentinelSceneId: string | null;
  lastSentinelDate: string | null;
  lastNdwi: number | null;
  lastNdvi: number | null;
  lastWaterSpreadM2: number | null;
  compositeScore: number | null;
  rankInDistrict: number | null;
  rechargeM3Yr: number | null;
  costInr: number | null;
  costPerM3Inr: number | null;
  rechargePotentialScore: number | null;
  costEfficiencyScore: number | null;
  feasibilityScore: number | null;
  communityScore: number | null;
  status: string;
}

const FALLBACK_SAMPLE: WorkedCaseData = {
  id: "illustrative-sample-sellur",
  isIllustrativeFallback: true,
  name: "Sellur Kanmai (Sample Profile)",
  osmId: "way/136448547",
  sourceUrl: "https://www.openstreetmap.org/way/136448547",
  type: "POND / KANMAI",
  districtName: "Madurai",
  state: "Tamil Nadu",
  lat: 9.9408,
  lng: 78.1159,
  catchmentAreaM2: 73691,
  areaM2: 0,
  elevationM: 135,
  slopePct: 1.5,
  rainfallMmYr: 1169.2,
  soilHsg: "C",
  soilTextureClass: "Clay Loam",
  siltationPct: 32,
  encroachmentPct: 14,
  downstreamCount: 2,
  lastSentinelSceneId: "S2C_43PHM_20261123_0_L2A",
  lastSentinelDate: "2026-11-23T05:25:59.519Z",
  lastNdwi: -0.6417,
  lastNdvi: 0.7115,
  lastWaterSpreadM2: 0,
  compositeScore: 64.93,
  rankInDistrict: 2,
  rechargeM3Yr: 5211.13,
  costInr: 222000,
  costPerM3Inr: 42.6,
  rechargePotentialScore: 50,
  costEfficiencyScore: 50,
  feasibilityScore: 63.5,
  communityScore: 100,
  status: "ENRICHED",
};

function selectWorkedCase(items: HomepageWaterBodyItem[]): WorkedCaseData {
  if (!items || items.length === 0) return FALLBACK_SAMPLE;

  const preferred =
    items.find(
      (i) =>
        i.name.toLowerCase().includes("sellur") &&
        (i.enrichmentComplete ?? Boolean(i.latestScore)) &&
        Boolean(i.latestScore)
    ) ??
    items.find(
      (i) =>
        i.districtName.toLowerCase().includes("madurai") &&
        !i.name.includes("#") &&
        Boolean(i.latestScore)
    ) ??
    items.find((i) => (i.enrichmentComplete ?? true) && Boolean(i.latestScore)) ??
    items[0];

  if (!preferred) return FALLBACK_SAMPLE;

  return {
    id: preferred.id,
    isIllustrativeFallback: false,
    name: preferred.name,
    osmId: preferred.osmId ?? "OSM Structure",
    sourceUrl: preferred.sourceUrl ?? null,
    type: preferred.type,
    districtName: preferred.districtName,
    state: preferred.state,
    lat: preferred.lat,
    lng: preferred.lng,
    catchmentAreaM2: preferred.catchmentAreaM2 ?? null,
    areaM2: preferred.areaM2,
    elevationM: preferred.elevationM ?? null,
    slopePct: preferred.slopePct ?? null,
    rainfallMmYr: preferred.rainfallMmYr ?? null,
    soilHsg: preferred.soilHsg ?? null,
    soilTextureClass: preferred.soilTextureClass ?? null,
    siltationPct: preferred.siltationPct ?? null,
    encroachmentPct: preferred.encroachmentPct ?? null,
    downstreamCount: preferred.downstreamCount ?? 0,
    lastSentinelSceneId: preferred.lastSentinelSceneId ?? null,
    lastSentinelDate: preferred.lastSentinelDate ?? null,
    lastNdwi: preferred.lastNdwi ?? null,
    lastNdvi: preferred.lastNdvi ?? null,
    lastWaterSpreadM2: preferred.lastWaterSpreadM2 ?? null,
    compositeScore: preferred.latestScore?.compositeScore ?? null,
    rankInDistrict: preferred.latestScore?.rankInDistrict ?? null,
    rechargeM3Yr: preferred.latestScore?.rechargeM3Yr ?? null,
    costInr: preferred.latestScore?.costInr ?? null,
    costPerM3Inr: preferred.latestScore?.costPerM3Inr ?? null,
    rechargePotentialScore: preferred.latestScore?.rechargePotentialScore ?? null,
    costEfficiencyScore: preferred.latestScore?.costEfficiencyScore ?? null,
    feasibilityScore: preferred.latestScore?.feasibilityScore ?? null,
    communityScore: preferred.latestScore?.communityScore ?? null,
    status: preferred.status,
  };
}

export function WorkedExampleSection({ items }: { items: HomepageWaterBodyItem[] }) {
  const site = selectWorkedCase(items);
  const [thumbFallback, setThumbFallback] = useState(false);
  const reduced = useReducedMotion();

  const thumbUrl =
    !site.isIllustrativeFallback && !thumbFallback
      ? `/api/waterbodies/${site.id}/thumbnail`
      : "/media/madurai-satellite-esri.jpg";

  const isCompletedStatus = site.status === "RESTORED" || site.status === "MONITORING";
  const isApprovedStatus =
    site.status === "PLANNED" || site.status === "RESTORING" || isCompletedStatus;

  return (
    <section
      id="case-study"
      aria-labelledby="case-study-heading"
      className="bg-[#F5F8F2] text-[#1E2F2A] py-16 sm:py-24 px-4 sm:px-6 lg:px-8 border-b border-[#B9D9CC]"
    >
      <div className="mx-auto max-w-[1280px] space-y-10">
        <Reveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#276B5B]">
                Worked Case Study · End-to-End Provenance
              </span>
              <h2
                id="case-study-heading"
                className="font-serif font-semibold text-3xl sm:text-5xl leading-[1.04] text-[#1E2F2A]"
              >
                One tank. One journey. One verifiable workflow.
              </h2>
            </div>

            <div className="space-y-2 max-w-md">
              <p className="text-sm sm:text-base text-[#465850] leading-relaxed">
                Follow how a single traditional basin in Madurai moves from satellite discovery to
                modelled hydrological ranking, documented intervention planning, and post-monsoon
                verification.
              </p>
              {site.isIllustrativeFallback ? (
                <p className="inline-block rounded-control bg-[#E9B94D]/25 border border-[#C98A1A]/50 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#1E2F2A]">
                  ILLUSTRATIVE SAMPLE DATA — NOT A VERIFIED RESTORATION RECORD
                </p>
              ) : (
                <p className="inline-block rounded-control bg-[#DCEBDD] border border-[#B9D9CC] px-3 py-1.5 font-mono text-[11px] text-[#294C40]">
                  LIVE DB RECORD · MODELLED ESTIMATE &amp; OBSERVED SATELLITE (RESTORATION PENDING)
                </p>
              )}
            </div>
          </div>
        </Reveal>

        {/* Unified Subject Header */}
        <div className="rounded-panel bg-[#FFFFFF] border border-[#B9D9CC] shadow-[0_14px_38px_rgba(30,47,42,0.06)] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#DCEBDD]">
            <div className="lg:col-span-5 relative aspect-[16/10] lg:aspect-auto lg:min-h-[290px] bg-[#1E2F2A] overflow-hidden">
              {/* Uses API route SVG/PNG fallback gracefully when satellite tile loads or fails */}
              {thumbUrl.startsWith("/api/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumbUrl}
                  alt={`Coordinate-centered satellite view of ${site.name} in ${site.districtName}`}
                  onError={() => setThumbFallback(true)}
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <Image
                  src="/media/madurai-satellite-esri.jpg"
                  alt={`Satellite basin context of ${site.name} in ${site.districtName}`}
                  fill
                  sizes="(max-width: 1024px) 100vw, 480px"
                  className="object-cover"
                />
              )}
              <span className="absolute top-3 left-3 rounded-full bg-[#1E2F2A]/90 border border-[#B9D9CC]/40 px-3 py-1 font-mono text-[10px] text-[#DCEBDD]">
                {site.isIllustrativeFallback
                  ? "Illustrative Madurai Satellite Context"
                  : "OSM + Esri Coordinate Capture"}
              </span>
            </div>

            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#276B5B]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    {site.districtName}, {site.state}
                  </span>
                  <span>·</span>
                  <span>{site.osmId}</span>
                  <span>·</span>
                  <span className="tabular-metrics">
                    {site.lat.toFixed(4)}°N, {site.lng.toFixed(4)}°E
                  </span>
                </div>
                <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1E2F2A]">
                  {site.name}
                </h3>
                <p className="text-sm text-[#465850] leading-relaxed">
                  Structure class <strong className="text-[#1E2F2A]">{site.type}</strong> inside
                  the Vaigai drainage network, connected to{" "}
                  <strong className="text-[#1E2F2A]">{site.downstreamCount} downstream</strong>{" "}
                  cascade units.{" "}
                  {site.areaM2 > 0
                    ? `Mapped water-body polygon area: ${formatNumber(Math.round(site.areaM2))} m².`
                    : "Polygon footprint pending full boundary trace; enrichment anchored to DEM catchment."}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#DCEBDD]">
                <div className="flex flex-wrap gap-6 font-mono tabular-metrics">
                  <div>
                    <p className="text-[10px] uppercase text-[#465850]">Status</p>
                    <p className="text-sm font-semibold text-[#294C40]">{site.status}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-[#465850]">Priority Score</p>
                    <p className="text-sm font-semibold text-[#1E2F2A]">
                      {site.compositeScore !== null ? `${site.compositeScore.toFixed(1)} / 100` : "Unscored"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-[#465850]">D8 Catchment</p>
                    <p className="text-sm font-semibold text-[#1E2F2A]">
                      {site.catchmentAreaM2
                        ? `${formatNumber(Math.round(site.catchmentAreaM2))} m²`
                        : "Pending"}
                    </p>
                  </div>
                </div>

                {!site.isIllustrativeFallback ? (
                  <Link
                    href={`/waterbody/${site.id}`}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#344B45] text-[#F5F8F2] px-5 py-2 font-mono text-xs hover:bg-[#398B78] transition-colors"
                  >
                    <span>Inspect Full Record</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <Link
                    href="/detection"
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#344B45] text-[#F5F8F2] px-5 py-2 font-mono text-xs hover:bg-[#398B78] transition-colors"
                  >
                    <span>Ingest District Data</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Four Coherent Workflow Chapters */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#DCEBDD]">
            {/* 01 DETECTION */}
            <motion.article
              initial={reduced ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.5, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
              className="p-6 space-y-3 hover:bg-[#F5F8F2]/55 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#276B5B]">
                  01 · DETECTION
                </span>
                <Compass className="w-4 h-4 text-[#276B5B]" aria-hidden="true" />
              </div>
              <h4 className="font-serif text-xl font-semibold text-[#1E2F2A]">
                Registry &amp; Environment
              </h4>
              <p className="text-xs sm:text-sm text-[#465850] leading-relaxed">
                Ingested via OpenStreetMap ({site.osmId}) and enriched with climate and terrain
                rasters.
              </p>
              <dl className="space-y-1.5 pt-2 border-t border-[#EDF4EC] font-mono text-[11px] tabular-metrics">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#465850]">Elevation / Slope</dt>
                  <dd className="text-[#1E2F2A] font-medium">
                    {site.elevationM ?? "--"} m · {site.slopePct ?? "--"}%
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#465850]">Rainfall (NASA)</dt>
                  <dd className="text-[#1E2F2A] font-medium">
                    {site.rainfallMmYr ? `${site.rainfallMmYr.toFixed(0)} mm/yr` : "--"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#465850]">Soil (SoilGrids)</dt>
                  <dd className="text-[#1E2F2A] font-medium">
                    {site.soilTextureClass ?? "Clay Loam"} · HSG {site.soilHsg ?? "--"}
                  </dd>
                </div>
              </dl>
            </motion.article>

            {/* 02 PRIORITISATION */}
            <motion.article
              initial={reduced ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.5, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
              className="p-6 space-y-3 hover:bg-[#F5F8F2]/55 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#276B5B]">
                  02 · PRIORITISATION
                </span>
                <Layers className="w-4 h-4 text-[#276B5B]" aria-hidden="true" />
              </div>
              <h4 className="font-serif text-xl font-semibold text-[#1E2F2A]">
                {site.compositeScore !== null
                  ? `Score ${site.compositeScore.toFixed(1)} / 100`
                  : "Scoring Pending"}
              </h4>
              {site.compositeScore !== null ? (
                <div className="h-1.5 w-full rounded-full bg-[#EDF4EC] overflow-hidden">
                  <motion.div
                    initial={reduced ? false : { scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.9, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    style={{
                      width: `${Math.min(100, Math.max(4, site.compositeScore))}%`,
                      transformOrigin: "left",
                    }}
                    className="h-full rounded-full bg-[#398B78]"
                  />
                </div>
              ) : null}
              <p className="text-xs sm:text-sm text-[#465850] leading-relaxed">
                {site.rankInDistrict
                  ? `Ranked #${site.rankInDistrict} in ${site.districtName} by weighted hydrological yield and community reliance.`
                  : "Awaiting hydrological score calculation."}
              </p>
              <dl className="space-y-1.5 pt-2 border-t border-[#EDF4EC] font-mono text-[11px] tabular-metrics">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#465850]">Est. Recharge</dt>
                  <dd className="text-[#294C40] font-semibold">
                    {site.rechargeM3Yr ? `${formatNumber(Math.round(site.rechargeM3Yr))} m³/yr` : "--"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#465850]">Unit Efficiency</dt>
                  <dd className="text-[#1E2F2A] font-medium">
                    {site.costPerM3Inr ? `₹${site.costPerM3Inr.toFixed(1)} / m³` : "--"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#465850]">Community Need</dt>
                  <dd className="text-[#1E2F2A] font-medium">
                    {site.communityScore !== null ? `${Math.round(site.communityScore)} / 100` : "--"}
                  </dd>
                </div>
              </dl>
            </motion.article>

            {/* 03 ACTION */}
            <motion.article
              initial={reduced ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.5, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="p-6 space-y-3 hover:bg-[#F5F8F2]/55 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#8C5A08]">
                  03 · ACTION
                </span>
                <Clock className="w-4 h-4 text-[#8C5A08]" aria-hidden="true" />
              </div>
              <h4 className="font-serif text-xl font-semibold text-[#1E2F2A]">
                Intervention Status
              </h4>
              <ul className="space-y-2 text-xs text-[#465850] leading-relaxed">
                <li className="rounded-control bg-[#EDF4EC] px-3 py-2 border border-[#B9D9CC]">
                  <span className="font-mono text-[10px] uppercase font-semibold text-[#294C40] block">
                    Suggested (Modelled)
                  </span>
                  Desilt {site.siltationPct ?? 30}% bed depth &amp; clear feeder inlet (
                  {site.costInr ? formatCompactInr(site.costInr) : "CPWD rate"}).
                </li>
                <li className="rounded-control bg-[#F5F8F2] px-3 py-2 border border-[#DCEBDD]">
                  <span className="font-mono text-[10px] uppercase font-semibold text-[#465850] block">
                    Approved (Planner Pipeline)
                  </span>
                  {isApprovedStatus
                    ? "Included in district planning queue."
                    : "Pending district planner approval."}
                </li>
                <li className="rounded-control bg-[#F5F8F2] px-3 py-2 border border-[#DCEBDD]">
                  <span className="font-mono text-[10px] uppercase font-semibold text-[#465850] block">
                    Completed (Civil Works)
                  </span>
                  {isCompletedStatus
                    ? "Restoration logged; under monitoring."
                    : "0% completed — no restoration claimed."}
                </li>
              </ul>
            </motion.article>

            {/* 04 VERIFICATION */}
            <motion.article
              initial={reduced ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.5, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="p-6 space-y-3 hover:bg-[#F5F8F2]/55 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#276B5B]">
                  04 · VERIFICATION
                </span>
                <ShieldCheck className="w-4 h-4 text-[#276B5B]" aria-hidden="true" />
              </div>
              <h4 className="font-serif text-xl font-semibold text-[#1E2F2A]">
                Sentinel-2 Baseline
              </h4>
              <p className="text-xs sm:text-sm text-[#465850] leading-relaxed">
                {site.lastSentinelSceneId
                  ? `Latest L2A scene recorded ${site.lastSentinelDate ? site.lastSentinelDate.slice(0, 10) : "recently"}. Outcome remains unverified until post-work monitoring.`
                  : "Awaiting cloud-free Sentinel-2 baseline observation."}
              </p>
              <dl className="space-y-1.5 pt-2 border-t border-[#EDF4EC] font-mono text-[11px] tabular-metrics">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#465850]">Scene ID</dt>
                  <dd className="text-[#1E2F2A] truncate max-w-[140px]" title={site.lastSentinelSceneId ?? ""}>
                    {site.lastSentinelSceneId ? site.lastSentinelSceneId.slice(0, 17) : "Pending"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#465850]">NDWI / NDVI</dt>
                  <dd className="text-[#1E2F2A] font-medium">
                    {site.lastNdwi !== null ? site.lastNdwi.toFixed(2) : "--"} /{" "}
                    {site.lastNdvi !== null ? site.lastNdvi.toFixed(2) : "--"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#465850]">MRV Proof</dt>
                  <dd className="inline-flex items-center gap-1 text-[#8C5A08] font-medium">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    {isCompletedStatus ? "Active Monitoring" : "Baseline Only"}
                  </dd>
                </div>
              </dl>
            </motion.article>
          </div>
        </div>
      </div>
    </section>
  );
}
