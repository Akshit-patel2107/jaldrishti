"use client";

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

export interface CohortRadarScores {
  rechargePotentialScore: number;
  costEfficiencyScore: number;
  feasibilityScore: number;
  communityScore: number;
  encroachmentRiskScore: number;
}

export function CohortRadar({
  selectedName,
  selectedScores,
  cohortAvgScores,
}: {
  selectedName: string | null;
  selectedScores: CohortRadarScores | null;
  cohortAvgScores: CohortRadarScores;
}) {
  const data = [
    {
      axis: "Recharge",
      site: selectedScores?.rechargePotentialScore ?? 0,
      cohort: cohortAvgScores.rechargePotentialScore,
    },
    {
      axis: "Cost Eff.",
      site: selectedScores?.costEfficiencyScore ?? 0,
      cohort: cohortAvgScores.costEfficiencyScore,
    },
    {
      axis: "Feasibility",
      site: selectedScores?.feasibilityScore ?? 0,
      cohort: cohortAvgScores.feasibilityScore,
    },
    {
      axis: "Community",
      site: selectedScores?.communityScore ?? 0,
      cohort: cohortAvgScores.communityScore,
    },
    {
      axis: "Low Encroach.",
      site: selectedScores ? 100 - selectedScores.encroachmentRiskScore : 0,
      cohort: 100 - cohortAvgScores.encroachmentRiskScore,
    },
  ];

  return (
    <div className="w-full h-[215px]">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="56%" margin={{ top: 8, right: 20, bottom: 8, left: 20 }}>
          <PolarGrid stroke="rgba(255,255,255,0.14)" />
          <PolarAngleAxis
            dataKey="axis"
            tick={{ fill: "#CBD5E1", fontSize: 10, fontFamily: "monospace" }}
          />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            name="Cohort Avg"
            dataKey="cohort"
            stroke="#38BDF8"
            fill="#38BDF8"
            fillOpacity={0.22}
          />
          {selectedScores ? (
            <Radar
              name={selectedName ?? "Selected Site"}
              dataKey="site"
              stroke="#A3E635"
              fill="#A3E635"
              fillOpacity={0.32}
            />
          ) : null}
          <Tooltip
            contentStyle={{
              backgroundColor: "rgba(4,21,27,0.92)",
              borderColor: "rgba(56,189,248,0.4)",
              borderRadius: "10px",
              fontSize: "11px",
              fontFamily: "monospace",
              color: "#F8FAFC",
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
