"use client";

import { motion, useReducedMotion } from "framer-motion";

export function StepwellBlueprintSVG({
  areaM2,
  catchmentAreaM2,
  elevationM,
  slopePct,
  typeLabel = "TRADITIONAL STRUCTURE",
}: {
  areaM2?: number | null;
  catchmentAreaM2?: number | null;
  elevationM?: number | null;
  slopePct?: number | null;
  typeLabel?: string;
}) {
  const reducedMotion = useReducedMotion();

  return (
    <div className="relative rounded-control border border-white/15 bg-abyss/60 p-3 overflow-hidden">
      <div className="flex items-center justify-between font-mono text-[10px] text-aqua uppercase tracking-widest mb-2">
        <span>CAD CROSS-SECTION // {typeLabel}</span>
        <span className="tabular-metrics">
          {elevationM !== null && elevationM !== undefined ? `${elevationM.toFixed(1)}m ASL` : "DEM PENDING"}
        </span>
      </div>
      <svg
        viewBox="0 0 420 170"
        className="w-full h-auto"
        role="img"
        aria-label="Hydrological stepwell and aquifer recharge schematic"
      >
        <defs>
          <pattern id="bp-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(125,211,252,0.08)" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="420" height="170" fill="url(#bp-grid)" />

        {/* Catchment terrain slope */}
        <path
          d="M 14 48 L 125 68 L 138 68 L 138 92 L 154 92 L 154 114 L 172 114 L 172 132 L 248 132 L 248 114 L 266 114 L 266 92 L 282 92 L 282 68 L 406 62"
          fill="none"
          stroke="rgba(248,250,252,0.85)"
          strokeWidth="1.2"
        />

        {/* Water table & stored water level inside stepped basin */}
        <path
          d="M 156 106 L 264 106"
          stroke="#38BDF8"
          strokeWidth="1.4"
          strokeDasharray="4 3"
        />
        <rect
          x="173"
          y="114"
          width="74"
          height="18"
          fill="rgba(56,189,248,0.16)"
          stroke="rgba(94,234,212,0.45)"
          strokeWidth="0.8"
        />

        {/* Subsurface aquifer stratum */}
        <path
          d="M 14 148 Q 110 140 210 148 T 406 146"
          fill="none"
          stroke="rgba(163,230,53,0.55)"
          strokeWidth="1.1"
          strokeDasharray="3 4"
        />

        {/* Animated recharge flow paths */}
        <motion.path
          d="M 28 42 L 124 61 L 160 98"
          fill="none"
          stroke="#5EEAD4"
          strokeWidth="1.4"
          strokeDasharray="6 6"
          animate={reducedMotion ? undefined : { strokeDashoffset: [24, 0] }}
          transition={{ repeat: Infinity, duration: 2.2, ease: "linear" }}
        />
        <motion.path
          d="M 210 120 L 210 156"
          fill="none"
          stroke="#A3E635"
          strokeWidth="1.6"
          strokeDasharray="5 5"
          animate={reducedMotion ? undefined : { strokeDashoffset: [20, 0] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: "linear" }}
        />
        <polygon points="210,162 206,154 214,154" fill="#A3E635" />

        {/* Dimension callouts */}
        <text x="20" y="34" fill="#CBD5E1" fontSize="9" fontFamily="monospace">
          {catchmentAreaM2 ? `CATCHMENT ${(catchmentAreaM2 / 10000).toFixed(2)} ha` : "CATCHMENT D8"}
          {slopePct !== null && slopePct !== undefined ? ` • SLOPE ${slopePct.toFixed(1)}%` : ""}
        </text>
        <text x="168" y="100" fill="#7DD3FC" fontSize="9" fontFamily="monospace">
          {areaM2 ? `AREA ${Math.round(areaM2).toLocaleString("en-IN")} m2` : "BASIN"}
        </text>
        <text x="255" y="160" fill="#A3E635" fontSize="9" fontFamily="monospace">
          AQUIFER RECHARGE FLUX
        </text>
      </svg>
    </div>
  );
}
