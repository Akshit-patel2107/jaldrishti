"use client";

import { MoveHorizontal } from "lucide-react";
import { useRef, useState } from "react";

export function BeforeAfterSlider({
  beforeSrc = "/media/drought-earth.jpg",
  afterSrc = "/media/restored-tank.jpg",
  beforeLabel = "Degraded Silted Bed",
  afterLabel = "Restored Monsoon Storage",
}: {
  beforeSrc?: string;
  afterSrc?: string;
  beforeLabel?: string;
  afterLabel?: string;
}) {
  const [position, setPosition] = useState(50);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(96, Math.max(4, pct)));
  };

  return (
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
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      className="relative w-full aspect-[16/9] max-h-[520px] rounded-panel overflow-hidden border border-white/15 select-none touch-none cursor-ew-resize"
    >
      {/* After image full layer */}
      <img
        src={afterSrc}
        alt={afterLabel}
        className="absolute inset-0 w-full h-full object-cover"
        loading="lazy"
      />

      {/* Before image clipped */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <img
          src={beforeSrc}
          alt={beforeLabel}
          className="absolute inset-0 w-full h-full object-cover"
          loading="lazy"
        />
      </div>

      {/* Labels */}
      <span className="absolute top-4 left-4 rounded-full bg-abyss/80 border border-white/20 px-3 py-1 font-mono text-[11px] uppercase text-amber">
        {beforeLabel}
      </span>
      <span className="absolute top-4 right-4 rounded-full bg-abyss/80 border border-white/20 px-3 py-1 font-mono text-[11px] uppercase text-rechargeLime">
        {afterLabel}
      </span>

      {/* Divider + accessible range control */}
      <div
        className="absolute inset-y-0 w-0.5 bg-inkLight shadow-[0_0_16px_rgba(56,189,248,0.7)] pointer-events-none"
        style={{ left: `${position}%` }}
      >
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-abyss/90 border border-cyanEnergy flex items-center justify-center text-cyanEnergy shadow-lg">
          <MoveHorizontal className="w-4 h-4" aria-hidden="true" />
        </div>
      </div>

      <input
        type="range"
        min={4}
        max={96}
        value={Math.round(position)}
        aria-label="Compare degraded earth and restored tank condition"
        onChange={(e) => setPosition(Number(e.target.value))}
        className="sr-only"
      />
    </div>
  );
}
