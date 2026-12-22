import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/db";

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@jaldrishti.org";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!Jaldrishti2026";
  const adminName = process.env.SEED_ADMIN_NAME ?? "JALDRISHTI Administrator";

  const passwordHash = await bcrypt.hash(adminPassword, 12);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { name: adminName, role: UserRole.ADMIN },
    create: {
      email: adminEmail,
      passwordHash,
      name: adminName,
      role: UserRole.ADMIN,
    },
  });

  const effectiveFrom = new Date("2025-04-01T00:00:00.000Z");

  const unitRates = [
    {
      code: "DESILTATION_PER_M3",
      label: "Mechanical / Manual Tank & Baoli Desiltation",
      unit: "INR / m3",
      rateInr: 185,
      state: null,
      sourceCitation: "CPWD & State MGNREGA Earthwork Schedule of Rates (FY 2025-26 Planning Baseline)",
    },
    {
      code: "STRUCTURAL_REPAIR_PER_M2",
      label: "Lime-Mortar Masonry, Step & Embankment Stabilization",
      unit: "INR / m2",
      rateInr: 1450,
      state: null,
      sourceCitation: "CPWD Heritage & Minor Irrigation Masonry Repair SOR (FY 2025-26 Planning Baseline)",
    },
    {
      code: "INLET_OUTLET_REPAIR_LS",
      label: "Inlet Channel, Silt Trap & Surplus Weir Rehabilitation",
      unit: "INR / structure",
      rateInr: 65000,
      state: null,
      sourceCitation: "State Minor Irrigation Department Standard Weir Rehabilitation Norm (FY 2025-26)",
    },
    {
      code: "FENCING_PER_M",
      label: "Perimeter Demarcation & Anti-Encroachment Fencing",
      unit: "INR / m",
      rateInr: 850,
      state: null,
      sourceCitation: "CPWD Civil Boundary Demarcation Rate Table (FY 2025-26)",
    },
    {
      code: "PLANTATION_PER_HA",
      label: "Catchment Vegetative Bunding & Native Riparian Plantation",
      unit: "INR / ha",
      rateInr: 115000,
      state: null,
      sourceCitation: "National Afforestation & Watershed Development Norm (FY 2025-26)",
    },
  ];

  for (const rate of unitRates) {
    const existing = await prisma.unitRate.findFirst({
      where: { code: rate.code, state: null, isActive: true },
    });
    if (!existing) {
      await prisma.unitRate.create({
        data: {
          code: rate.code,
          label: rate.label,
          unit: rate.unit,
          rateInr: rate.rateInr,
          state: rate.state,
          effectiveFrom,
          sourceCitation: rate.sourceCitation,
          isActive: true,
          updatedByUserId: admin.id,
        },
      });
    }
  }

  const assumptions = [
    {
      key: "AVG_SILT_DEPTH_M",
      valueNumeric: 1.2,
      unit: "m",
      sourceNote:
        "Central Water Commission / Atal Bhujal Yojana average silt accumulation planning baseline for unmaintained tanks",
    },
    {
      key: "STORAGE_DEPTH_M",
      valueNumeric: 2.5,
      unit: "m",
      sourceNote:
        "Jal Shakti Abhiyan / NITI Aayog effective live-storage depth assumption for traditional community tanks",
    },
    {
      key: "CAPTURE_EFFICIENCY",
      valueNumeric: 0.75,
      unit: "ratio (0-1)",
      sourceNote:
        "Monsoon direct capture efficiency accounting for feeder channel conveyance losses",
    },
    {
      key: "ET_PROXY_MM",
      valueNumeric: 420,
      unit: "mm / yr",
      sourceNote:
        "IMD semi-arid / sub-humid effective annual evaporation & interception planning baseline",
    },
    {
      key: "CONTINGENCY_PCT",
      valueNumeric: 10,
      unit: "%",
      sourceNote: "CPWD DPR physical & engineering contingency allocation standard",
    },
    {
      key: "DEFAULT_CN_VALUE",
      valueNumeric: 78,
      unit: "CN (0-100)",
      sourceNote:
        "USDA TR-55 Curve Number fallback for semi-arid rural mixed catchment when OSM landuse tags are absent",
    },
  ];

  for (const item of assumptions) {
    await prisma.planningAssumption.upsert({
      where: { key: item.key },
      update: {},
      create: {
        key: item.key,
        valueNumeric: item.valueNumeric,
        unit: item.unit,
        sourceNote: item.sourceNote,
        effectiveFrom,
      },
    });
  }

  console.info(`Seeded ADMIN (${admin.email}), ${unitRates.length} UnitRates, and ${assumptions.length} PlanningAssumptions.`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
