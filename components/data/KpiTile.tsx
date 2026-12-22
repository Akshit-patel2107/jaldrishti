import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { GlassCard } from "../glass/GlassCard";

export function KpiTile({
  label,
  value,
  sublabel,
  badge,
  variant = "dark",
  className,
}: {
  label: string;
  value: string;
  sublabel?: string;
  badge?: ReactNode;
  variant?: "dark" | "light";
  className?: string;
}) {
  return (
    <GlassCard
      variant={variant}
      interactive
      padding="md"
      className={cn("min-h-[144px] flex flex-col justify-between min-w-0", className)}
    >
      <div className="space-y-2 min-w-0">
        <span className="block font-mono text-[11px] uppercase tracking-[0.14em] truncate text-[#398B78]">
          {label}
        </span>
        {badge ? <div className="max-w-full overflow-hidden">{badge}</div> : null}
      </div>
      <div className="mt-3 min-w-0">
        <p className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E2F2A] leading-none tabular-metrics tracking-tight">
          {value}
        </p>
        {sublabel ? (
          <p className="mt-2 font-mono text-xs truncate text-[#52645C]">{sublabel}</p>
        ) : null}
      </div>
    </GlassCard>
  );
}
