import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

declare global {
  var prismaClient: PrismaClient | undefined;
}

export function getPrisma() {
  if (!globalThis.prismaClient) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL belum dikonfigurasi.");
    }

    globalThis.prismaClient = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
  }

  return globalThis.prismaClient;
}
