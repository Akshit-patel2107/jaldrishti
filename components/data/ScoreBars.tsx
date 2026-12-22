"use client";

import { motion, useReducedMotion } from "framer-motion";

export interface ScoreBarItem {
  label: string;
  value: number;
  weightLabel: string;
  tone?: "cyan" | "lime" | "amber" | "critical";
}

export function ScoreBars({ items }: { items: ScoreBarItem[] }) {
  const reducedMotion = useReducedMotion();

  const barColor = (tone: ScoreBarItem["tone"]) => {
    switch (tone) {
      case "lime":
        return "bg-rechargeLime";
      case "amber":
        return "bg-amber";
      case "critical":
        return "bg-critical";
      default:
        return "bg-cyanEnergy";
    }
  };

  return (
    <div className="space-y-3.5">
      {items.map((item) => {
        const clamped = Math.min(100, Math.max(0, item.value));
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-inkLight">
                {item.label}{" "}
                <span className="text-inkMuted/70 text-[11px]">({item.weightLabel})</span>
              </span>
              <span className="tabular-metrics text-aqua font-semibold">
                {clamped.toFixed(1)} / 100
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${barColor(item.tone)}`}
                initial={{ scaleX: reducedMotion ? clamped / 100 : 0 }}
                animate={{ scaleX: clamped / 100 }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: "left center" }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
