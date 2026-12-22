"use client";

import { Database, Clock, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export function ProvenanceBadge({
  source,
  timestamp,
  cached,
  stale,
  detailUrl,
  className,
}: {
  source: string;
  timestamp?: string | null;
  cached?: boolean;
  stale?: boolean;
  detailUrl?: string | null;
  className?: string;
}) {
  const formattedTime = timestamp
    ? new Date(timestamp).toISOString().replace("T", " ").slice(0, 16) + " UTC"
    : "Unfetched";

  return (
    <span
      title={detailUrl ? `${source} — ${detailUrl} (${formattedTime})` : `${source} (${formattedTime})`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] tabular-metrics",
        stale
          ? "border-amber/40 bg-amber/10 text-amber"
          : "border-white/15 bg-panel/70 text-inkMuted",
        className
      )}
    >
      {stale ? (
        <AlertTriangle className="w-3 h-3 text-amber shrink-0" aria-hidden="true" />
      ) : (
        <Database className="w-3 h-3 text-aqua shrink-0" aria-hidden="true" />
      )}
      <span className="text-inkLight">{source}</span>
      <span className="opacity-60">•</span>
      <Clock className="w-3 h-3 opacity-70 shrink-0" aria-hidden="true" />
      <span>{formattedTime}</span>
      {cached ? <span className="text-cyanEnergy">[CACHED]</span> : null}
    </span>
  );
}
