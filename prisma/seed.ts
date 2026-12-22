import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/db";
import { DEFAULT_ASSUMPTIONS, DEFAULT_UNIT_RATES } from "../lib/hydro/baselineConfig";

async function main() {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Jaldrishti@2026";
  const defaultHash = await bcrypt.hash(adminPassword, 12);

  const operators = [
    {
      email: (process.env.SEED_ADMIN_EMAIL ?? "admin@jaldrishti.in").toLowerCase(),
      phone: "+919000000001",
      name: process.env.SEED_ADMIN_NAME ?? "JALDRISHTI Admin Operator",
      role: UserRole.ADMIN,
      passwordHash: defaultHash,
    },
    {
      email: "admin@jaldrishti.org",
      phone: "+919000000002",
      name: "JALDRISHTI Administrator",
      role: UserRole.ADMIN,
      passwordHash: defaultHash,
    },
    {
      email: "official@jaldrishti.in",
      phone: "+919000000003",
      name: "District Water Official",
      role: UserRole.OFFICIAL,
      passwordHash: defaultHash,
    },
    {
      email: "planner@jaldrishti.in",
      phone: "+919000000004",
      name: "District Water Planner",
      role: UserRole.GOVT_PLANNER,
      passwordHash: defaultHash,
    },
    {
      email: "csr@jaldrishti.in",
      phone: "+919000000005",
      name: "CSR Impact Funder",
      role: UserRole.CSR_FUNDER,
      passwordHash: defaultHash,
    },
    {
      email: "validator@jaldrishti.in",
      phone: "+919000000006",
      name: "Panchayat Field Validator",
      role: UserRole.FIELD_VALIDATOR,
      passwordHash: defaultHash,
    },
    {
      email: "citizen@jaldrishti.in",
      phone: "+919000000007",
      name: "Village Citizen Reporter",
      role: UserRole.CITIZEN,
      passwordHash: defaultHash,
    },
  ];

  let adminId = "";
  for (const op of operators) {
    const user = await prisma.user.upsert({
      where: { email: op.email },
      update: { name: op.name, role: op.role, phone: op.phone, isActive: true },
      create: op,
    });
    if (!adminId && op.role === UserRole.ADMIN) {
      adminId = user.id;
    }
  }

  for (const rate of DEFAULT_UNIT_RATES) {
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
          effectiveFrom: new Date(rate.effectiveFrom),
          sourceCitation: rate.sourceCitation,
          isActive: true,
          updatedByUserId: adminId || null,
        },
      });
    }
  }

  for (const item of DEFAULT_ASSUMPTIONS) {
    await prisma.planningAssumption.upsert({
      where: { key: item.key },
      update: {},
      create: {
        key: item.key,
        valueNumeric: item.valueNumeric,
        unit: item.unit,
        sourceNote: item.sourceNote,
        effectiveFrom: new Date(item.effectiveFrom),
      },
    });
  }

  console.info(
    `Seeded ${operators.length} RBAC operators, ${DEFAULT_UNIT_RATES.length} UnitRates, and ${DEFAULT_ASSUMPTIONS.length} PlanningAssumptions.`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
