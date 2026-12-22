"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ObservationPoint {
  sceneId: string;
  acquiredAt: string;
  cloudCoverPct: number;
  ndwiMean: number;
  ndviMean: number;
  waterSpreadM2: number;
  waterBodyName?: string;
}

export function IndexChart({ data }: { data: ObservationPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="h-[260px] flex items-center justify-center rounded-control border border-white/10 bg-abyss/50 px-4 text-center">
        <p className="font-mono text-xs text-inkMuted">
          No Sentinel-2 L2A COG observations recorded yet. Run site enrichment or MRV monitoring.
        </p>
      </div>
    );
  }

  const formatted = data.map((d) => ({
    ...d,
    dateLabel: d.acquiredAt.slice(0, 10),
  }));

  return (
    <div className="w-full h-[270px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={formatted} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
          <XAxis
            dataKey="dateLabel"
            stroke="#CBD5E1"
            tick={{ fontSize: 11, fontFamily: "monospace" }}
          />
          <YAxis
            domain={[-1, 1]}
            stroke="#CBD5E1"
            tick={{ fontSize: 11, fontFamily: "monospace" }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "rgba(4, 21, 27, 0.92)",
              borderColor: "rgba(56, 189, 248, 0.4)",
              borderRadius: "12px",
              fontFamily: "monospace",
              fontSize: "11px",
              color: "#F8FAFC",
            }}
            formatter={(val: number, name: string) => [val.toFixed(4), name]}
            labelFormatter={(label, payload) => {
              const item = payload?.[0]?.payload as ObservationPoint | undefined;
              return item
                ? `${label} • ${item.sceneId} (Cloud ${item.cloudCoverPct.toFixed(1)}%)`
                : String(label);
            }}
          />
          <Legend wrapperStyle={{ fontSize: "11px", fontFamily: "monospace" }} />
          <Line
            type="monotone"
            dataKey="ndwiMean"
            name="NDWI (Water)"
            stroke="#38BDF8"
            strokeWidth={2.2}
            dot={{ r: 3.5, fill: "#38BDF8" }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="ndviMean"
            name="NDVI (Vegetation)"
            stroke="#A3E635"
            strokeWidth={2}
            dot={{ r: 3, fill: "#A3E635" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
