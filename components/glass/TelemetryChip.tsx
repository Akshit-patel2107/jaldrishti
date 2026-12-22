import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function TelemetryChip({
  icon,
  label,
  value,
  tone = "cyan",
  className,
}: {
  icon?: ReactNode;
  label: string;
  value: string;
  tone?: "cyan" | "lime" | "amber" | "critical" | "neutral";
  className?: string;
}) {
  const toneStyles: Record<typeof tone, string> = {
    cyan: "border-[#B9D9CC] text-[#344B45] bg-[#EDF4EC]",
    lime: "border-[#398B78]/40 text-[#344B45] bg-[#DCEBDD]",
    amber: "border-[#E9B94D]/55 text-[#7A5408] bg-[#E9B94D]/15",
    critical: "border-[#D97868]/50 text-[#9B3D2F] bg-[#D97868]/15",
    neutral: "border-[#B9D9CC] text-[#1E2F2A] bg-[#FFFFFF]",
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-mono tabular-metrics",
        toneStyles[tone],
        className
      )}
    >
      {icon ? <span className="shrink-0 text-[#398B78]">{icon}</span> : null}
      <span className="uppercase tracking-wider text-[10px] text-[#52645C]">{label}</span>
      <span className="font-semibold text-[#1E2F2A]">{value}</span>
    </div>
  );
}
