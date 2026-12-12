import { config } from "dotenv";
import { getMagmaAccessToken } from "@/lib/magma/client";
import { getPrisma } from "@/lib/prisma";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const prisma = process.env.DATABASE_URL ? getPrisma() : undefined;
  try {
    await getMagmaAccessToken();
    console.log("MAGMA token is ready in the server-side cache; value not displayed.");
  } finally {
    if (prisma) await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "MAGMA token provisioning failed.",
  );
  process.exitCode = 1;
});
