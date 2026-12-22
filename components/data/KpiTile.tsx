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
      className={cn("min-h-[144px] flex flex-col justify-between", className)}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={cn(
            "font-mono text-[11px] uppercase tracking-[0.14em]",
            variant === "light" ? "text-darkText/75" : "text-aqua"
          )}
        >
          {label}
        </span>
        {badge}
      </div>
      <div className="mt-3">
        <p className="font-display text-4xl sm:text-5xl leading-none tabular-metrics tracking-tight">
          {value}
        </p>
        {sublabel ? (
          <p
            className={cn(
              "mt-2 font-mono text-xs line-clamp-1",
              variant === "light" ? "text-darkText/75" : "text-inkMuted"
            )}
          >
            {sublabel}
          </p>
        ) : null}
      </div>
    </GlassCard>
  );
}
