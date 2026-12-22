"use client";

import { MoveHorizontal } from "lucide-react";
import Image from "next/image";
import { useCallback, useRef, useState } from "react";

export function BeforeAfterSlider({
  beforeSrc = "/media/madurai-lake-aerial.jpg",
  afterSrc = "/media/madurai-degraded-eri.jpg",
  beforeAlt = "Vegetation-invaded dry lakebed at Thandalai Lake in Tamil Nadu",
  afterAlt = "Retained water storage within granite steps at Vandiyur Teppakulam, Madurai",
  beforeLabel = "BEFORE · Degraded Dry Bed",
  afterLabel = "AFTER · Active Storage Reference",
  caption,
}: {
  beforeSrc?: string;
  afterSrc?: string;
  beforeAlt?: string;
  afterAlt?: string;
  beforeLabel?: string;
  afterLabel?: string;
  caption?: string;
}) {
  const [position, setPosition] = useState(50);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const clampPct = (val: number) => Math.min(96, Math.max(4, Math.round(val * 10) / 10));

  const updateFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(clampPct(pct));
  }, []);

  return (
    <figure className="space-y-3">
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        className="relative w-full aspect-[4/3] sm:aspect-[16/9] max-h-[560px] rounded-panel overflow-hidden border border-[#B9D9CC]/45 shadow-[0_18px_44px_rgba(18,30,27,0.28)] select-none touch-none cursor-ew-resize bg-[#1E2F2A]"
      >
        {/* Base After Layer */}
        <Image
          src={afterSrc}
          alt={afterAlt}
          fill
          sizes="(max-width: 768px) 100vw, 1280px"
          quality={85}
          className="object-cover object-center pointer-events-none"
        />

        {/* Clipped Before Layer (identical full-bleed geometry prevents image squishing) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <Image
            src={beforeSrc}
            alt={beforeAlt}
            fill
            sizes="(max-width: 768px) 100vw, 1280px"
            quality={85}
            className="object-cover object-center"
          />
        </div>

        {/* Crisp Editorial Corner Badges */}
        <span className="pointer-events-none absolute top-3 left-3 sm:top-4 sm:left-4 z-10 max-w-[44%] truncate rounded-full bg-[#1E2F2A]/90 border border-[#E9B94D]/55 px-3 py-1 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#E9B94D]">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute top-3 right-3 sm:top-4 sm:right-4 z-10 max-w-[44%] truncate rounded-full bg-[#1E2F2A]/90 border border-[#B9D9CC]/50 px-3 py-1 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#F5F8F2]">
          {afterLabel}
        </span>

        {/* Divider Line & Visual Handle */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-[#FFFFFF] shadow-[0_0_12px_rgba(0,0,0,0.45)]"
          style={{ left: `${position}%` }}
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-[#F5F8F2] border-2 border-[#294C40] flex items-center justify-center text-[#1E2F2A] shadow-lg transition-transform">
            <MoveHorizontal className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>

        {/* Accessible Keyboard & Touch Range Input aligned to Divider Handle */}
        <input
          type="range"
          min={4}
          max={96}
          step={1}
          value={Math.round(position)}
          aria-label="Before and after water body comparison slider"
          aria-valuetext={`${Math.round(position)}% before state shown, ${100 - Math.round(position)}% reference storage state shown`}
          onChange={(e) => setPosition(clampPct(Number(e.target.value)))}
          onKeyDown={(e) => {
            if (e.key === "Home") {
              e.preventDefault();
              setPosition(4);
            } else if (e.key === "End") {
              e.preventDefault();
              setPosition(96);
            } else if (e.key === "PageDown") {
              e.preventDefault();
              setPosition((p) => clampPct(p - 10));
            } else if (e.key === "PageUp") {
              e.preventDefault();
              setPosition((p) => clampPct(p + 10));
            }
          }}
          className="absolute inset-0 z-20 w-full h-full opacity-0 cursor-ew-resize peer"
        />

        {/* Visible Keyboard Focus Ring over Handle */}
        <div
          aria-hidden="true"
          style={{ left: `${position}%` }}
          className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-12 h-12 rounded-full ring-0 peer-focus-visible:ring-4 peer-focus-visible:ring-[#E9B94D] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[#1E2F2A]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#DCEBDD]">
        <span>Drag divider or use Left / Right Arrow keys to compare states</span>
        <span className="tabular-metrics text-[#E9B94D]">
          Split: {Math.round(position)}% / {100 - Math.round(position)}%
        </span>
      </div>

      {caption ? (
        <figcaption className="rounded-control bg-[#1E2F2A]/75 border border-[#B9D9CC]/25 px-4 py-2.5 font-mono text-[11px] text-[#DCEBDD] leading-relaxed">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
