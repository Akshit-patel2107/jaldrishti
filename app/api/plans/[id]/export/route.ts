import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { renderDprPlanPdfBuffer } from "@/lib/mrv/dprPdf";
import { apiError, ROLE_CAPABILITIES } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvEscape(v: string | number): string {
  const str = String(v);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireRole(req, ROLE_CAPABILITIES.OPTIMIZE_AND_PLAN);
  if (auth.error) return auth.error;

  const format = (req.nextUrl.searchParams.get("format") ?? "csv").toLowerCase();
  if (!["csv", "geojson", "pdf"].includes(format)) {
    return apiError(400, "INVALID_FORMAT", "Supported formats: csv, geojson, pdf");
  }

  const plan = await prisma.restorationPlan.findUnique({
    where: { id: context.params.id },
    include: {
      district: true,
      items: {
        orderBy: { rank: "asc" },
        include: { waterBody: true },
      },
    },
  });

  if (!plan) {
    return apiError(404, "PLAN_NOT_FOUND", "Restoration plan not found");
  }

  const safeSlug = plan.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48);

  if (format === "csv") {
    const header = [
      "Rank",
      "WaterBodyID",
      "Name",
      "Type",
      "District",
      "State",
      "Lat",
      "Lng",
      "AreaM2",
      "CostINR",
      "ExpectedRechargeM3Yr",
      "CompositeScore",
      "SourceURL",
    ].join(",");

    const lines = plan.items.map((item) =>
      [
        item.rank,
        item.waterBodyId,
        csvEscape(item.waterBody.name),
        item.waterBody.type,
        csvEscape(plan.district.name),
        csvEscape(plan.district.state),
        item.waterBody.lat,
        item.waterBody.lng,
        item.waterBody.areaM2,
        item.costInr,
        item.rechargeM3Yr,
        item.score,
        csvEscape(item.waterBody.sourceUrl),
      ].join(",")
    );

    return new NextResponse([header, ...lines].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeSlug}.csv"`,
      },
    });
  }

  if (format === "geojson") {
    const featureCollection = {
      type: "FeatureCollection",
      properties: {
        planId: plan.id,
        name: plan.name,
        district: plan.district.name,
        state: plan.district.state,
        budgetInr: plan.budgetInr,
        totalCostInr: plan.totalCostInr,
        expectedRechargeM3Yr: plan.expectedRechargeM3Yr,
        algorithmVersion: plan.algorithmVersion,
      },
      features: plan.items.map((item) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [item.waterBody.lng, item.waterBody.lat],
        },
        properties: {
          rank: item.rank,
          waterBodyId: item.waterBodyId,
          name: item.waterBody.name,
          type: item.waterBody.type,
          areaM2: item.waterBody.areaM2,
          costInr: item.costInr,
          rechargeM3Yr: item.rechargeM3Yr,
          score: item.score,
          sourceUrl: item.waterBody.sourceUrl,
        },
      })),
    };

    return new NextResponse(JSON.stringify(featureCollection, null, 2), {
      headers: {
        "Content-Type": "application/geo+json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeSlug}.geojson"`,
      },
    });
  }

  const [assumptions, rates] = await Promise.all([
    prisma.planningAssumption.findMany({ orderBy: { key: "asc" } }),
    prisma.unitRate.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
  ]);

  const pdfBuffer = await renderDprPlanPdfBuffer({
    planId: plan.id,
    planName: plan.name,
    districtName: plan.district.name,
    state: plan.district.state,
    budgetInr: plan.budgetInr,
    totalCostInr: plan.totalCostInr,
    expectedRechargeM3Yr: plan.expectedRechargeM3Yr,
    weightedCostPerM3Inr: plan.weightedCostPerM3Inr,
    algorithmVersion: plan.algorithmVersion,
    createdAt: plan.createdAt.toISOString(),
    items: plan.items.map((item) => ({
      rank: item.rank,
      name: item.waterBody.name,
      type: item.waterBody.type,
      lat: item.waterBody.lat,
      lng: item.waterBody.lng,
      areaM2: item.waterBody.areaM2,
      costInr: item.costInr,
      rechargeM3Yr: item.rechargeM3Yr,
      score: item.score,
    })),
    assumptions: assumptions.map((a) => ({
      key: a.key,
      valueNumeric: a.valueNumeric,
      unit: a.unit,
      sourceNote: a.sourceNote,
    })),
    rates: rates.map((r) => ({
      code: r.code,
      label: r.label,
      rateInr: r.rateInr,
      unit: r.unit,
      sourceCitation: r.sourceCitation,
    })),
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeSlug}-dpr.pdf"`,
    },
  });
}
