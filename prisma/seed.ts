import { config } from "dotenv";
import { z } from "zod";
import { hashPassword } from "../lib/auth";
import { getPrisma } from "../lib/prisma";

config({ path: ".env.local" });
config({ path: ".env" });

const demoAccountConfigSchema = z.object({
  DEMO_CITIZEN_EMAIL: z.string().trim().email().max(254),
  DEMO_CITIZEN_PASSWORD: z.string().min(12).max(72),
  DEMO_AGENCY_EMAIL: z.string().trim().email().max(254),
  DEMO_AGENCY_PASSWORD: z.string().min(12).max(72),
  DEMO_CITIZEN_NAME: z.string().trim().min(2).max(100).default("Warga Demo"),
  DEMO_AGENCY_NAME: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .default("Instansi Demo"),
});

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Seeder akun demo tidak dapat dijalankan di production.");
  }

  const parsedConfig = demoAccountConfigSchema.safeParse(process.env);
  if (!parsedConfig.success) {
    const invalidKeys = [
      ...new Set(
        parsedConfig.error.issues.map((issue) => String(issue.path[0])),
      ),
    ];
    throw new Error(
      `Konfigurasi seeder tidak valid: ${invalidKeys.join(", ")}.`,
    );
  }

  const config = parsedConfig.data;
  const accounts = [
    {
      email: config.DEMO_CITIZEN_EMAIL.toLowerCase(),
      name: config.DEMO_CITIZEN_NAME,
      password: config.DEMO_CITIZEN_PASSWORD,
      role: "CITIZEN" as const,
    },
    {
      email: config.DEMO_AGENCY_EMAIL.toLowerCase(),
      name: config.DEMO_AGENCY_NAME,
      password: config.DEMO_AGENCY_PASSWORD,
      role: "AGENCY" as const,
    },
  ];

  if (accounts[0].email === accounts[1].email) {
    throw new Error("Email akun demo warga dan instansi harus berbeda.");
  }

  const accountsWithHashes = await Promise.all(
    accounts.map(async ({ password, ...account }) => ({
      ...account,
      passwordHash: await hashPassword(password),
    })),
  );

  const prisma = getPrisma();
  try {
    const result = await prisma.$transaction(async (transaction) => {
      let created = 0;
      let existing = 0;

      for (const account of accountsWithHashes) {
        const current = await transaction.user.findUnique({
          where: { email: account.email },
          select: { role: true },
        });

        if (current) {
          if (current.role !== account.role) {
            throw new Error(
              "Email demo yang sudah ada memiliki role berbeda; tidak ada perubahan yang diterapkan.",
            );
          }
          existing += 1;
          continue;
        }

        await transaction.user.create({ data: account });
        created += 1;
      }

      return { created, existing };
    });

    console.log(
      `Seeder selesai: ${result.created} akun dibuat, ${result.existing} akun sudah ada dan tidak diubah.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    "Seeder akun demo gagal:",
    error instanceof Error ? error.message : "Kesalahan tidak diketahui.",
  );
  process.exitCode = 1;
});
