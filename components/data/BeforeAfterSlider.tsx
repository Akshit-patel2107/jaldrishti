"use client";

import { MoveHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function BeforeAfterSlider({
  beforeSrc = "/media/madurai-lake-aerial.jpg",
  afterSrc = "/media/madurai-degraded-eri.jpg",
  beforeLabel = "Degraded / Silt-Choked Bed",
  afterLabel = "Active Madurai Tank Storage",
  caption,
  externalPosition,
}: {
  beforeSrc?: string;
  afterSrc?: string;
  beforeLabel?: string;
  afterLabel?: string;
  caption?: string;
  externalPosition?: number;
}) {
  const [position, setPosition] = useState(50);
  const [userDragged, setUserDragged] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!userDragged && typeof externalPosition === "number") {
      setPosition(Math.min(94, Math.max(6, externalPosition)));
    }
  }, [externalPosition, userDragged]);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setUserDragged(true);
    setPosition(Math.min(95, Math.max(5, pct)));
  };

  return (
    <div className="space-y-2.5">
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
        className="relative w-full aspect-[16/9] max-h-[540px] rounded-panel overflow-hidden border border-[#B9D9CC] shadow-[0_20px_50px_rgba(30,47,42,0.12)] select-none touch-none cursor-ew-resize bg-[#344B45]"
      >
        <img
          src={afterSrc}
          alt={afterLabel}
          className="absolute inset-0 w-full h-full object-cover"
          loading="lazy"
        />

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

        <span className="absolute top-4 left-4 rounded-full bg-[#1E2F2A]/85 backdrop-blur-sm border border-[#E9B94D]/45 px-3.5 py-1 font-mono text-[11px] uppercase tracking-wider text-[#E9B94D]">
          {beforeLabel}
        </span>
        <span className="absolute top-4 right-4 rounded-full bg-[#1E2F2A]/85 backdrop-blur-sm border border-[#B9D9CC]/45 px-3.5 py-1 font-mono text-[11px] uppercase tracking-wider text-[#DCEBDD]">
          {afterLabel}
        </span>

        <div
          className="absolute inset-y-0 w-0.5 bg-[#FFFFFF] shadow-[0_0_16px_rgba(30,47,42,0.5)] pointer-events-none"
          style={{ left: `${position}%` }}
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#FFFFFF] border-2 border-[#344B45] flex items-center justify-center text-[#344B45] shadow-lg">
            <MoveHorizontal className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>

        <input
          type="range"
          min={5}
          max={95}
          value={Math.round(position)}
          aria-label="Compare degraded and active water storage states"
          onChange={(e) => {
            setUserDragged(true);
            setPosition(Number(e.target.value));
          }}
          className="sr-only"
        />
      </div>
      {caption ? (
        <p className="font-mono text-[11px] text-[#52645C] leading-relaxed">{caption}</p>
      ) : null}
    </div>
  );
}
