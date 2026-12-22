"use client";

import { Filter } from "lucide-react";

export interface MapFiltersState {
  districtId: string;
  type: string;
  status: string;
  minScore: string;
  enrichmentComplete: string;
}

export function MapFiltersDrawer({
  filters,
  districts,
  onChange,
  onReset,
}: {
  filters: MapFiltersState;
  districts: Array<{ id: string; name: string; state: string }>;
  onChange: (next: MapFiltersState) => void;
  onReset: () => void;
}) {
  return (
    <div className="glass-dark rounded-card p-5 space-y-4 w-full lg:w-72">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-xs uppercase tracking-widest text-aqua flex items-center gap-2">
          <Filter className="w-3.5 h-3.5" aria-hidden="true" />
          Map Filters
        </h2>
        <button
          type="button"
          onClick={onReset}
          className="font-mono text-[11px] text-inkMuted hover:text-inkLight"
        >
          Reset
        </button>
      </div>

      <div className="space-y-3 text-xs">
        <div>
          <label htmlFor="f-district" className="block font-mono text-[11px] text-inkMuted mb-1">
            District
          </label>
          <select
            id="f-district"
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
          <label htmlFor="f-type" className="block font-mono text-[11px] text-inkMuted mb-1">
            Structure Type
          </label>
          <select
            id="f-type"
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
          <label htmlFor="f-status" className="block font-mono text-[11px] text-inkMuted mb-1">
            Workflow Status
          </label>
          <select
            id="f-status"
            value={filters.status}
            onChange={(e) => onChange({ ...filters, status: e.target.value })}
            className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-inkLight"
          >
            <option value="">All Statuses</option>
            {["DETECTED", "ENRICHED", "VALIDATED", "PLANNED", "RESTORED", "MONITORING"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-min-score" className="block font-mono text-[11px] text-inkMuted mb-1">
            Min Composite Score
          </label>
          <input
            id="f-min-score"
            type="number"
            min={0}
            max={100}
            placeholder="0"
            value={filters.minScore}
            onChange={(e) => onChange({ ...filters, minScore: e.target.value })}
            className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-inkLight"
          />
        </div>

        <div>
          <label htmlFor="f-complete" className="block font-mono text-[11px] text-inkMuted mb-1">
            Enrichment Completeness
          </label>
          <select
            id="f-complete"
            value={filters.enrichmentComplete}
            onChange={(e) => onChange({ ...filters, enrichmentComplete: e.target.value })}
            className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-inkLight"
          >
            <option value="">All Sites</option>
            <option value="true">Complete & Scored Only</option>
            <option value="false">Missing Field Survey</option>
          </select>
        </div>
      </div>
    </div>
  );
}
