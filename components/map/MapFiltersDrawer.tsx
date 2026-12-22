"use client";

import { SlidersHorizontal, X } from "lucide-react";

export interface MapFiltersState {
  districtId: string;
  type: string;
  status: string;
  minScore: string;
  maxCost: string;
  enrichmentComplete: string;
}

export function MapFiltersDrawer({
  open,
  filters,
  districts,
  onChange,
  onReset,
  onClose,
}: {
  open: boolean;
  filters: MapFiltersState;
  districts: Array<{ id: string; name: string; state: string }>;
  onChange: (next: MapFiltersState) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Map Filters"
      className="fixed inset-0 z-[70] flex justify-end bg-black/50 backdrop-blur-xs"
    >
      <div className="w-full sm:w-96 h-full glass-dark border-l border-white/15 p-6 flex flex-col justify-between overflow-y-auto">
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs uppercase tracking-widest text-aqua flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              Geospatial Filters
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close filters drawer"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label htmlFor="mf-district" className="block font-mono text-[11px] text-inkMuted mb-1">
                District
              </label>
              <select
                id="mf-district"
                value={filters.districtId}
                onChange={(e) => onChange({ ...filters, districtId: e.target.value })}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-inkLight"
              >
                <option value="">All Districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}, {d.state}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mf-type" className="block font-mono text-[11px] text-inkMuted mb-1">
                Structure Type
              </label>
              <select
                id="mf-type"
                value={filters.type}
                onChange={(e) => onChange({ ...filters, type: e.target.value })}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-inkLight"
              >
                <option value="">All Types</option>
                {["BAOLI", "TANK", "KUND", "ERI", "AHAR", "POND", "RESERVOIR", "OTHER"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mf-status" className="block font-mono text-[11px] text-inkMuted mb-1">
                Workflow Status
              </label>
              <select
                id="mf-status"
                value={filters.status}
                onChange={(e) => onChange({ ...filters, status: e.target.value })}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-inkLight"
              >
                <option value="">All Statuses</option>
                {["DETECTED", "ENRICHED", "VALIDATED", "PLANNED", "RESTORED", "MONITORING"].map(
                  (s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="mf-min-score" className="font-mono text-[11px] text-inkMuted">
                  Min Composite Score
                </label>
                <span className="font-mono text-rechargeLime">
                  {filters.minScore || "0"}
                </span>
              </div>
              <input
                id="mf-min-score"
                type="range"
                min={0}
                max={95}
                step={5}
                value={Number(filters.minScore || 0)}
                onChange={(e) =>
                  onChange({ ...filters, minScore: e.target.value === "0" ? "" : e.target.value })
                }
                className="w-full accent-rechargeLime"
              />
            </div>

            <div>
              <label htmlFor="mf-max-cost" className="block font-mono text-[11px] text-inkMuted mb-1">
                Max Restoration Cost (INR)
              </label>
              <input
                id="mf-max-cost"
                type="number"
                min={0}
                step={100000}
                placeholder="No cap"
                value={filters.maxCost}
                onChange={(e) => onChange({ ...filters, maxCost: e.target.value })}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-inkLight"
              />
            </div>

            <div>
              <label htmlFor="mf-complete" className="block font-mono text-[11px] text-inkMuted mb-1">
                Enrichment Completeness
              </label>
              <select
                id="mf-complete"
                value={filters.enrichmentComplete}
                onChange={(e) => onChange({ ...filters, enrichmentComplete: e.target.value })}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-inkLight"
              >
                <option value="">All Sites</option>
                <option value="true">Complete & Scored Only</option>
                <option value="false">Pending Field Survey</option>
              </select>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex gap-3">
          <button
            type="button"
            onClick={onReset}
            className="min-h-[44px] flex-1 rounded-control border border-white/20 text-xs font-mono uppercase text-inkMuted hover:text-inkLight"
          >
            Reset All
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
