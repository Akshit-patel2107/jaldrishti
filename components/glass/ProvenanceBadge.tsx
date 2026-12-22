"use client";

import { AlertTriangle, Clock, Database } from "lucide-react";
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
    : "Pending sync";

  return (
    <span
      title={detailUrl ? `${source} — ${detailUrl} (${formattedTime})` : `${source} (${formattedTime})`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] tabular-metrics",
        stale
          ? "border-[#E9B94D]/60 bg-[#E9B94D]/15 text-[#7A5408]"
          : "border-[#B9D9CC] bg-[#EDF4EC] text-[#52645C]",
        className
      )}
    >
      {stale ? (
        <AlertTriangle className="w-3 h-3 text-[#B87A14] shrink-0" aria-hidden="true" />
      ) : (
        <Database className="w-3 h-3 text-[#398B78] shrink-0" aria-hidden="true" />
      )}
      <span className="text-[#1E2F2A] font-medium">{source}</span>
      <span className="opacity-60">•</span>
      <Clock className="w-3 h-3 opacity-70 shrink-0" aria-hidden="true" />
      <span>{formattedTime}</span>
      {cached ? <span className="text-[#398B78] font-semibold">[CACHED]</span> : null}
    </span>
  );
}
