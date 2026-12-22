import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pgPool: Pool | undefined;
};

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL ?? "";
  return Boolean(url && !url.includes("[YOUR-PASSWORD]") && url.startsWith("postgres"));
}

function getPgPool(): Pool {
  if (!globalForPrisma.pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString || connectionString.includes("[YOUR-PASSWORD]")) {
      throw new Error("DATABASE_URL is not configured with a valid database password");
    }
    const useSsl =
      connectionString.includes("supabase.co") ||
      connectionString.includes("supabase.com") ||
      connectionString.includes("sslmode=require");
    let cleanConnectionString = connectionString;
    if (useSsl) {
      try {
        const parsedUrl = new URL(connectionString);
        parsedUrl.searchParams.delete("sslmode");
        parsedUrl.searchParams.delete("uselibpqcompat");
        cleanConnectionString = parsedUrl.toString();
      } catch {
        cleanConnectionString = connectionString.replace(/[?&]sslmode=[^&]+/g, "");
      }
    }
    globalForPrisma.pgPool = new Pool({
      connectionString: cleanConnectionString,
      max: 6,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 20000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 5000,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
    globalForPrisma.pgPool.on("error", (err) => {
      console.warn("[db] Idle pg pool error handled:", err.message);
    });
  }
  return globalForPrisma.pgPool;
}

function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const adapter = new PrismaPg(getPgPool());
    globalForPrisma.prisma = new PrismaClient({
      adapter,
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
  }
  return globalForPrisma.prisma;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const val = Reflect.get(client, prop, client);
    return typeof val === "function" ? val.bind(client) : val;
  },
});
