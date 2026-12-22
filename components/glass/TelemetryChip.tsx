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
    cyan: "border-cyanEnergy/30 text-cyanEnergy bg-abyss/75",
    lime: "border-rechargeLime/35 text-rechargeLime bg-abyss/75",
    amber: "border-amber/35 text-amber bg-abyss/75",
    critical: "border-critical/40 text-critical bg-abyss/75",
    neutral: "border-white/15 text-inkLight bg-abyss/75",
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 backdrop-blur-md text-xs font-mono tabular-metrics",
        toneStyles[tone],
        className
      )}
    >
      {icon ? <span className="shrink-0">{icon}</span> : null}
      <span className="uppercase tracking-wider text-[10px] text-inkMuted">{label}</span>
      <span className="font-semibold text-inkLight">{value}</span>
    </div>
  );
}
