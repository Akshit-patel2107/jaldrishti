"use client";

import { useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

export function AnimatedCounter({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  fallbackText = "Syncing...",
}: {
  value: number | null;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  fallbackText?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.25 });
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState<number>(value ?? 0);

  useEffect(() => {
    if (value === null || !inView) return;
    if (reducedMotion) {
      setDisplay(value);
      return;
    }

    let raf = 0;
    const durationMs = 950;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(value * eased);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, inView, reducedMotion]);

  if (value === null) {
    return (
      <span ref={ref} className="tabular-metrics">
        {fallbackText}
      </span>
    );
  }

  const formatted =
    decimals > 0
      ? display.toLocaleString("en-IN", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : Math.round(display).toLocaleString("en-IN");

  return (
    <span ref={ref} className="tabular-metrics">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
