"use client";

import { Calendar, Cloud, Layers, MoveHorizontal, X } from "lucide-react";
import { useEffect, useState } from "react";

interface GswResponse {
  dataset: string;
  providerMode: string;
  dataClass: "OBSERVED_SATELLITE" | "MODELLED_ESTIMATE" | "DEMO_DATA" | "MISSING";
  occurrencePct: number | null;
  seasonalityMonths: number | null;
  transitionClass: string;
  source: string;
}

interface SentinelResponse {
  dataset: string;
  providerMode: string;
  dataClass: "OBSERVED_SATELLITE" | "MODELLED_ESTIMATE" | "DEMO_DATA" | "MISSING";
  comparison: {
    before: {
      sceneId: string;
      acquiredAt: string;
      cloudCoverPct: number;
      mndwi: number;
      ndwi: number;
      waterSpreadM2: number;
    };
    after: {
      sceneId: string;
      acquiredAt: string;
      cloudCoverPct: number;
      mndwi: number;
      ndwi: number;
      waterSpreadM2: number;
    };
    deltaMndwi: number;
    deltaSpreadM2: number;
  } | null;
}

export function HistoricalComparisonSlider({
  open,
  onClose,
  waterBodyId,
  siteName,
  lat,
  lng,
  areaM2,
}: {
  open: boolean;
  onClose: () => void;
  waterBodyId?: string;
  siteName: string;
  lat: number;
  lng: number;
  areaM2: number;
}) {
  const [splitPct, setSplitPct] = useState(52);
  const [gsw, setGsw] = useState<GswResponse | null>(null);
  const [sentinel, setSentinel] = useState<SentinelResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const qsGsw = new URLSearchParams({
          lat: String(lat),
          lng: String(lng),
          areaM2: String(areaM2),
        });
        const qsS2 = new URLSearchParams({ lat: String(lat), lng: String(lng) });
        if (waterBodyId) {
          qsGsw.set("waterBodyId", waterBodyId);
          qsS2.set("waterBodyId", waterBodyId);
        }
        const [gRes, sRes] = await Promise.all([
          fetch(`/api/gee/gsw?${qsGsw.toString()}`, { cache: "no-store" }),
          fetch(`/api/gee/sentinel?${qsS2.toString()}`, { cache: "no-store" }),
        ]);
        if (!cancelled && gRes.ok) {
          setGsw((await gRes.json()) as GswResponse);
        }
        if (!cancelled && sRes.ok) {
          const sJson = (await sRes.json()) as SentinelResponse;
          if (!sJson.comparison && waterBodyId) {
            const liveS2 = await fetch(`/api/gee/sentinel?${qsS2.toString()}&refresh=1`, {
              cache: "no-store",
            });
            if (!cancelled && liveS2.ok) {
              setSentinel((await liveS2.json()) as SentinelResponse);
              return;
            }
          }
          setSentinel(sJson);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, waterBodyId, lat, lng, areaM2]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Historical Satellite & JRC GSW Comparison"
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="w-full max-w-3xl glass-dark rounded-panel p-5 sm:p-6 border border-white/20 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="font-mono text-[10px] uppercase tracking-widest text-aqua">
              JRC GSW (1984–2021) + COPERNICUS SENTINEL-2 L2A COMPARISON
            </span>
            <h2 className="font-display text-3xl uppercase leading-none mt-1 truncate">
              {siteName} — Historical Water Spread Analysis
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close historical comparison"
            className="w-9 h-9 rounded-full bg-abyss/80 border border-white/15 flex items-center justify-center hover:border-cyanEnergy shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Split Scrubber */}
        <div className="relative h-60 sm:h-72 rounded-card overflow-hidden border border-white/15 select-none">
          <img
            src="/media/restored-tank.jpg"
            alt="Historical peak monsoon water extent"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
          >
            <img
              src="/media/drought-basin.jpg"
              alt="Baseline dry / silted water body extent"
              className="w-full h-full object-cover brightness-90"
            />
          </div>

          <div
            className="absolute inset-y-0 w-0.5 bg-rechargeLime shadow-[0_0_12px_rgba(163,230,53,0.9)]"
            style={{ left: `${splitPct}%` }}
          >
            <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-rechargeLime text-darkText flex items-center justify-center shadow-lg">
              <MoveHorizontal className="w-4 h-4" />
            </span>
          </div>

          <div className="absolute top-3 left-3 rounded-full bg-abyss/85 border border-amber/40 px-3 py-1 font-mono text-[10px] text-amber">
            BASELINE:{" "}
            {sentinel?.comparison?.before.acquiredAt.slice(0, 10) ?? "Historical GSW Reference"}
          </div>
          <div className="absolute top-3 right-3 rounded-full bg-abyss/85 border border-rechargeLime/40 px-3 py-1 font-mono text-[10px] text-rechargeLime">
            LATEST:{" "}
            {sentinel?.comparison?.after.acquiredAt.slice(0, 10) ?? "Recent Sentinel-2 L2A"}
          </div>
        </div>

        <input
          type="range"
          min={5}
          max={95}
          value={splitPct}
          onChange={(e) => setSplitPct(Number(e.target.value))}
          aria-label="Historical imagery split slider"
          className="w-full accent-rechargeLime"
        />

        {loading ? (
          <p className="font-mono text-xs text-inkMuted">
            Querying JRC GSW + Copernicus Sentinel-2 metadata...
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
            <div className="rounded-control bg-abyss/75 border border-white/10 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-cyanEnergy font-semibold flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" /> JRC/GSW1_4/GlobalSurfaceWater
                </span>
                <span className="rounded-full bg-panel px-2 py-0.5 text-[9px] text-rechargeLime">
                  {gsw?.dataClass ?? "MODELLED_ESTIMATE"}
                </span>
              </div>
              <p className="text-inkLight">
                Historical Occurrence:{" "}
                <strong>
                  {gsw?.occurrencePct !== null && gsw?.occurrencePct !== undefined
                    ? `${gsw.occurrencePct.toFixed(1)}%`
                    : "Pending COG extract"}
                </strong>{" "}
                • Seasonality:{" "}
                <strong>
                  {gsw?.seasonalityMonths !== null && gsw?.seasonalityMonths !== undefined
                    ? `${gsw.seasonalityMonths.toFixed(1)} mo/yr`
                    : "—"}
                </strong>
              </p>
              <p className="text-[11px] text-inkMuted">{gsw?.transitionClass ?? "—"}</p>
            </div>

            <div className="rounded-control bg-abyss/75 border border-white/10 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-rechargeLime font-semibold flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" /> COPERNICUS/S2_SR_HARMONIZED
                </span>
                <span className="rounded-full bg-panel px-2 py-0.5 text-[9px] text-cyanEnergy">
                  {sentinel?.dataClass ?? "MISSING"}
                </span>
              </div>
              {sentinel?.comparison ? (
                <>
                  <p className="text-inkLight">
                    Delta MNDWI:{" "}
                    <strong>
                      {sentinel.comparison.deltaMndwi >= 0 ? "+" : ""}
                      {sentinel.comparison.deltaMndwi}
                    </strong>{" "}
                    • Spread:{" "}
                    <strong>
                      {sentinel.comparison.deltaSpreadM2 >= 0 ? "+" : ""}
                      {sentinel.comparison.deltaSpreadM2} m2
                    </strong>
                  </p>
                  <p className="text-[11px] text-inkMuted flex items-center gap-2">
                    <Cloud className="w-3 h-3" /> Cloud Cover: Before{" "}
                    {sentinel.comparison.before.cloudCoverPct.toFixed(1)}% → After{" "}
                    {sentinel.comparison.after.cloudCoverPct.toFixed(1)}%
                  </p>
                </>
              ) : (
                <p className="text-[11px] text-inkMuted">
                  No multi-date Sentinel-2 scenes cached for this structure yet. Enrich from /detection.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
