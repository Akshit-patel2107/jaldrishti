"use client";

import Link from "next/link";
import { useState } from "react";
import { formatNumber } from "@/lib/utils";

export interface DistrictHotspot {
  id: string;
  name: string;
  state: string;
  slug: string;
  lat: number;
  lng: number;
  waterBodyCount: number;
  scoredCount: number;
  rechargeM3Yr: number;
  avgCompositeScore: number | null;
}

// Bounding projection over India (68E..97.5E, 6.5N..37.2N)
function projectIndia(lat: number, lng: number): { x: number; y: number } {
  const minLng = 67.5;
  const maxLng = 98.0;
  const minLat = 6.5;
  const maxLat = 37.5;
  const x = ((lng - minLng) / (maxLng - minLng)) * 360 + 20;
  const y = ((maxLat - lat) / (maxLat - minLat)) * 380 + 20;
  return { x, y };
}

export function IndiaHotspotMap({ hotspots }: { hotspots: DistrictHotspot[] }) {
  const [hovered, setHovered] = useState<DistrictHotspot | null>(null);

  return (
    <div className="relative w-full">
      <div className="flex items-center justify-between mb-3">
        <span className="font-mono text-xs uppercase tracking-widest text-aqua">
          District Cohort Nodes ({hotspots.length})
        </span>
        {hovered ? (
          <span className="font-mono text-xs text-rechargeLime tabular-metrics">
            {hovered.name}, {hovered.state}: {hovered.waterBodyCount} structures
          </span>
        ) : (
          <span className="font-mono text-[11px] text-inkMuted">Select node to open Map Explorer</span>
        )}
      </div>

      <div className="relative rounded-control bg-abyss/70 border border-white/10 p-3">
        <svg
          viewBox="0 0 400 420"
          className="w-full max-h-[340px] mx-auto"
          role="img"
          aria-label="India district water body restoration hotspot map"
        >
          {/* Simplified India geographic silhouette path for spatial reference */}
          <path
            d="M 145 32 L 178 24 L 204 42 L 194 74 L 216 98 L 254 128 L 308 134 L 336 116 L 368 128 L 352 165 L 326 184 L 318 164 L 288 168 L 274 205 L 238 232 L 214 274 L 182 325 L 160 392 L 138 386 L 125 335 L 108 265 L 94 220 L 66 205 L 54 176 L 84 164 L 78 132 L 106 105 L 124 72 Z"
            fill="rgba(20, 107, 128, 0.16)"
            stroke="rgba(125, 211, 252, 0.35)"
            strokeWidth="1.4"
          />

          {/* Subtle lat/lon graticule */}
          {[100, 190, 280, 360].map((y) => (
            <line
              key={`h-${y}`}
              x1="20"
              y1={y}
              x2="380"
              y2={y}
              stroke="rgba(255,255,255,0.05)"
              strokeDasharray="3 4"
            />
          ))}
          {[100, 200, 300].map((x) => (
            <line
              key={`v-${x}`}
              x1={x}
              y1="20"
              x2={x}
              y2="400"
              stroke="rgba(255,255,255,0.05)"
              strokeDasharray="3 4"
            />
          ))}

          {hotspots.map((d) => {
            const { x, y } = projectIndia(d.lat, d.lng);
            const r = Math.min(13, Math.max(5, 4 + Math.sqrt(d.waterBodyCount) * 0.8));
            return (
              <Link key={d.id} href={`/map?districtId=${encodeURIComponent(d.id)}`}>
                <g
                  onMouseEnter={() => setHovered(d)}
                  onMouseLeave={() => setHovered(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={r + 5}
                    fill="rgba(163, 230, 53, 0.18)"
                    className="motion-safe:animate-pulse"
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill="#A3E635"
                    stroke="#04151B"
                    strokeWidth="1.5"
                  />
                  <text
                    x={x + r + 5}
                    y={y + 3}
                    fill="#F8FAFC"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {d.name}
                  </text>
                </g>
              </Link>
            );
          })}
        </svg>

        {hotspots.length === 0 ? (
          <p className="text-center font-mono text-xs text-inkMuted mt-2">
            No district polygons ingested yet. Run a district scan to populate live nodes.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {hotspots.slice(0, 4).map((d) => (
              <Link
                key={d.id}
                href={`/map?districtId=${encodeURIComponent(d.id)}`}
                className="flex items-center justify-between rounded-control bg-panel/60 border border-white/10 px-3 py-2 text-xs hover:border-cyanEnergy transition-colors"
              >
                <span className="font-medium text-inkLight truncate">
                  {d.name}, {d.state}
                </span>
                <span className="font-mono text-aqua tabular-metrics shrink-0">
                  {formatNumber(d.waterBodyCount)} sites
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
