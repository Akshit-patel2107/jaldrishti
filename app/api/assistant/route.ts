import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/db";
import { optimizeRestorationBudget } from "@/lib/hydro/optimizer";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";

export const runtime = "nodejs";

const querySchema = z.object({
  query: z.string().trim().min(2).max(500),
  districtId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.ANY_AUTHENTICATED);
  if (auth.error) return auth.error;

  const body: unknown = await req.json().catch(() => null);
  const parsed = querySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_ERROR", "Enter a GIS query", parsed.error.flatten());
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      answer: "Database is not connected yet. Configure DATABASE_URL and run npm run bootstrap.",
      records: [],
      suggestedFilterUrl: "/detection",
    });
  }

  const q = parsed.data.query.toLowerCase();
  const districtFilter = parsed.data.districtId;

  const sites = await prisma.waterBody.findMany({
    where: districtFilter ? { districtId: districtFilter } : undefined,
    include: {
      district: { select: { name: true, state: true } },
      scoreSnapshots: { take: 1, orderBy: { computedAt: "desc" } },
    },
    take: 250,
  });

  if (sites.length === 0) {
    return NextResponse.json({
      answer: "No water bodies are stored in the database yet. Run a district scan at /detection first.",
      records: [],
      suggestedFilterUrl: "/detection",
    });
  }

  const scored = sites
    .filter((s) => s.scoreSnapshots[0] !== undefined)
    .map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      district: s.district.name,
      state: s.state,
      status: s.status,
      encroachmentPct: s.encroachmentPct,
      jrcOccurrencePct: s.jrcHistoricalOccurrencePct,
      lastNdwi: s.lastNdwi,
      compositeScore: s.scoreSnapshots[0]!.compositeScore,
      rechargeM3Yr: s.scoreSnapshots[0]!.rechargeM3Yr,
      costInr: s.scoreSnapshots[0]!.costInr,
      costPerM3Inr: s.scoreSnapshots[0]!.costPerM3Inr,
    }))
    .sort((a, b) => b.compositeScore - a.compositeScore);

  // Intent 1: Budget outcome analysis (e.g., "50 lakh", "1 cr", "budget")
  const lakhMatch = q.match(/(\d+(?:\.\d+)?)\s*(lakh|lakhs|l)\b/);
  const crMatch = q.match(/(\d+(?:\.\d+)?)\s*(cr|crore|crores)\b/);
  if (q.includes("budget") || lakhMatch || crMatch) {
    const budgetInr = crMatch
      ? Number(crMatch[1]) * 10_000_000
      : lakhMatch
        ? Number(lakhMatch[1]) * 100_000
        : 5_000_000;

    const opt = optimizeRestorationBudget({
      budgetInr,
      candidates: scored.map((s) => ({
        waterBodyId: s.id,
        name: s.name,
        costInr: s.costInr,
        rechargeM3Yr: s.rechargeM3Yr,
        compositeScore: s.compositeScore,
        costPerM3Inr: s.costPerM3Inr,
      })),
    });

    return NextResponse.json({
      answer: `Exact 0/1 Knapsack optimization for INR ${budgetInr.toLocaleString("en-IN")} selects ${opt.selected.length} structures, allocating INR ${opt.totalCostInr.toLocaleString("en-IN")} for ${Math.round(opt.expectedRechargeM3Yr).toLocaleString("en-IN")} m3/yr recharge (weighted INR ${opt.weightedCostPerM3Inr.toFixed(2)}/m3).`,
      records: opt.selected,
      suggestedFilterUrl: "/pipeline",
    });
  }

  // Intent 2: Lost / encroached water bodies
  if (q.includes("lost") || q.includes("encroach")) {
    const flagged = sites
      .filter(
        (s) =>
          s.status === "LOST_CANDIDATE" ||
          (s.encroachmentPct ?? 0) >= 20 ||
          ((s.jrcHistoricalOccurrencePct ?? 0) >= 35 && (s.lastNdwi ?? 0) < 0)
      )
      .slice(0, 10)
      .map((s) => ({
        id: s.id,
        name: s.name,
        type: s.type,
        district: s.district.name,
        encroachmentPct: s.encroachmentPct,
        jrcOccurrencePct: s.jrcHistoricalOccurrencePct,
        lastNdwi: s.lastNdwi,
      }));

    return NextResponse.json({
      answer:
        flagged.length > 0
          ? `Found ${flagged.length} structures flagged for lost surface water or >=20% encroachment pressure from real DB observations.`
          : "No structures currently meet lost-water-body or >=20% encroachment thresholds in the active dataset.",
      records: flagged,
      suggestedFilterUrl: "/lost",
    });
  }

  // Intent 3: Compare top 5 tanks / priority water bodies
  const topN = q.includes("tank")
    ? scored.filter((s) => s.type === "TANK").slice(0, 5)
    : scored.slice(0, 5);

  return NextResponse.json({
    answer:
      topN.length > 0
        ? `Top ${topN.length} ranked structures from real computed ScoreSnapshots: ${topN
            .map(
              (s, idx) =>
                `#${idx + 1} ${s.name} (${s.district}) — Score ${s.compositeScore.toFixed(1)}, INR ${s.costInr.toLocaleString("en-IN")}, ${Math.round(s.rechargeM3Yr).toLocaleString("en-IN")} m3/yr`
            )
            .join(" | ")}.`
        : "Structures are ingested, but cohort scores are pending field survey measurements.",
    records: topN,
    suggestedFilterUrl: "/map",
  });
}
