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
  showSite = true,
}: {
  selectedName: string | null;
  selectedScores: CohortRadarScores | null;
  cohortAvgScores: CohortRadarScores;
  showSite?: boolean;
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
      axis: "Low Encroach",
      site: selectedScores ? 100 - selectedScores.encroachmentRiskScore : 0,
      cohort: 100 - cohortAvgScores.encroachmentRiskScore,
    },
  ];

  return (
    <div className="w-full h-[210px] overflow-visible">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart
          data={data}
          outerRadius="52%"
          margin={{ top: 10, right: 36, bottom: 10, left: 36 }}
        >
          <PolarGrid stroke="rgba(30,47,42,0.16)" />
          <PolarAngleAxis
            dataKey="axis"
            tick={{ fill: "#294C40", fontSize: 10, fontFamily: "monospace" }}
          />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            name="Cohort Avg"
            dataKey="cohort"
            stroke="#276B5B"
            fill="#5B9E9E"
            fillOpacity={0.28}
          />
          {showSite && selectedScores ? (
            <Radar
              name={selectedName ?? "Selected Site"}
              dataKey="site"
              stroke="#294C40"
              fill="#8C5A08"
              fillOpacity={0.3}
            />
          ) : null}
          <Tooltip
            contentStyle={{
              backgroundColor: "rgba(4,21,27,0.94)",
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
