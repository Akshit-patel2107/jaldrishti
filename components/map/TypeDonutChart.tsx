"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const TYPE_COLORS: Record<string, string> = {
  BAOLI: "#A3E635",
  TANK: "#38BDF8",
  KUND: "#5EEAD4",
  POND: "#7DD3FC",
  RESERVOIR: "#F59E0B",
  ERI: "#84CC16",
  AHAR: "#0E4A5C",
  OTHER: "#94A3B8",
};

export function TypeDonutChart({
  data,
}: {
  data: Array<{ type: string; value: number }>;
}) {
  if (data.length === 0) {
    return (
      <div className="h-24 flex items-center justify-center font-mono text-[11px] text-inkMuted">
        Awaiting scored distribution
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <div className="w-24 h-24 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="type"
              innerRadius={24}
              outerRadius={40}
              paddingAngle={3}
              stroke="none"
            >
              {data.map((entry) => (
                <Cell
                  key={entry.type}
                  fill={TYPE_COLORS[entry.type] ?? "#38BDF8"}
                />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: "rgba(4,21,27,0.94)",
                borderColor: "rgba(56,189,248,0.4)",
                borderRadius: "8px",
                fontSize: "10px",
                fontFamily: "monospace",
                color: "#F8FAFC",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex-1 min-w-0 space-y-1 text-[11px] font-mono">
        {data.slice(0, 4).map((d) => (
          <div key={d.type} className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 truncate">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: TYPE_COLORS[d.type] ?? "#38BDF8" }}
              />
              <span className="truncate text-inkMuted">{d.type}</span>
            </span>
            <span className="text-inkLight tabular-metrics shrink-0">
              {Math.round(d.value).toLocaleString("en-IN")}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
