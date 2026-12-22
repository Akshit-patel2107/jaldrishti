"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useState } from "react";

export function CircularGauge({
  value,
  max = 100,
  label,
  sublabel,
  size = 240,
}: {
  value: number | null;
  max?: number;
  label: string;
  sublabel?: string;
  size?: number;
}) {
  const reducedMotion = useReducedMotion();
  const gradId = useId();
  const clamped = value === null ? 0 : Math.min(max, Math.max(0, value));
  const pct = max > 0 ? clamped / max : 0;

  const [displayValue, setDisplayValue] = useState<number>(clamped);

  useEffect(() => {
    if (value === null) {
      setDisplayValue(0);
      return;
    }
    if (reducedMotion) {
      setDisplayValue(clamped);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 900;
    const from = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(from + (clamped - from) * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [clamped, reducedMotion, value]);

  const strokeWidth = 14;
  const radius = (size - strokeWidth * 2) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;
  const arcSpan = circumference * 0.78;
  const dashOffset = arcSpan * (1 - pct);

  // Tick marks around 280-degree arc
  const ticks = Array.from({ length: 29 }, (_, idx) => {
    const angleDeg = 130 + (idx / 28) * 280;
    const rad = (angleDeg * Math.PI) / 180;
    const rOuter = radius + 12;
    const rInner = radius + (idx % 4 === 0 ? 4 : 8);
    return {
      x1: cx + Math.cos(rad) * rInner,
      y1: cy + Math.sin(rad) * rInner,
      x2: cx + Math.cos(rad) * rOuter,
      y2: cy + Math.sin(rad) * rOuter,
      major: idx % 4 === 0,
    };
  });

  return (
    <div
      role="img"
      aria-label={
        value === null
          ? `${label}: awaiting scored structures`
          : `${label}: ${clamped.toFixed(1)} out of ${max}`
      }
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="55%" stopColor="#5EEAD4" />
            <stop offset="100%" stopColor="#A3E635" />
          </linearGradient>
        </defs>

        {ticks.map((t, i) => (
          <line
            key={i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.major ? "rgba(248,250,252,0.45)" : "rgba(203,213,225,0.2)"}
            strokeWidth={t.major ? 1.5 : 1}
          />
        ))}

        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth={strokeWidth}
          strokeDasharray={`${arcSpan} ${circumference}`}
          strokeLinecap="round"
          transform={`rotate(130 ${cx} ${cy})`}
        />

        {value !== null ? (
          <motion.circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcSpan} ${circumference}`}
            strokeLinecap="round"
            transform={`rotate(130 ${cx} ${cy})`}
            initial={{ strokeDashoffset: reducedMotion ? dashOffset : arcSpan }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ type: "spring", stiffness: 120, damping: 20, mass: 0.8 }}
          />
        ) : null}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-aqua">
          {label}
        </span>
        <span className="font-display text-5xl sm:text-6xl leading-none tabular-metrics text-inkLight mt-1">
          {value === null ? "—" : displayValue.toFixed(1)}
        </span>
        {sublabel ? (
          <span className="font-mono text-[11px] text-inkMuted mt-1.5 line-clamp-1">{sublabel}</span>
        ) : null}
      </div>
    </div>
  );
}
