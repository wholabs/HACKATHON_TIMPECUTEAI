import { config } from "dotenv";
import { getPrisma } from "../lib/prisma";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const prisma = getPrisma();
  await prisma.$queryRaw`SELECT 1`;
  console.log(
    "Database reachable. No demo accounts or operational data were seeded.",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
