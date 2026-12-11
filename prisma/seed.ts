import { config } from "dotenv";
import { hashPassword } from "../lib/auth";
import { getPrisma } from "../lib/prisma";

config({ path: ".env.local" });
config({ path: ".env" });

const demoAccounts = [
  {
    email: "warga@kentong.id",
    name: "Budi Santoso",
    password: "WargaKentong123!",
    role: "CITIZEN" as const,
    phone: "081234567890",
    districtCode: "SLEMAN",
  },
  {
    email: "petugas@kentong.id",
    name: "Petugas BPBD Sleman",
    password: "PetugasKentong123!",
    role: "AGENCY" as const,
    phone: "081234567891",
    districtCode: "SLEMAN",
  },
] as const;

async function main() {
  const prisma = getPrisma();
  const users = new Map<
    (typeof demoAccounts)[number]["role"],
    { id: string }
  >();

  for (const account of demoAccounts) {
    const passwordHash = await hashPassword(account.password);
    const user = await prisma.user.upsert({
      where: { email: account.email },
      create: {
        email: account.email,
        name: account.name,
        passwordHash,
        role: account.role,
        phone: account.phone,
        districtCode: account.districtCode,
      },
      update: {
        name: account.name,
        passwordHash,
        role: account.role,
        isActive: true,
        phone: account.phone,
        districtCode: account.districtCode,
      },
    });
    users.set(account.role, user);
  }

  const agency = users.get("AGENCY");
  const citizen = users.get("CITIZEN");
  if (!agency || !citizen) {
    throw new Error("Demo agency and citizen accounts are required.");
  }

  const zoneGeometry = {
    type: "Polygon",
    coordinates: [
      [
        [110.38, -7.52],
        [110.48, -7.52],
        [110.48, -7.42],
        [110.38, -7.42],
        [110.38, -7.52],
      ],
    ],
  };

  const existingZone = await prisma.hazardZone.findFirst({
    where: { name: "Zona Bahaya Merapi Demo" },
  });
  if (existingZone) {
    await prisma.hazardZone.update({
      where: { id: existingZone.id },
      data: {
        geometryGeoJson: zoneGeometry,
        status: "ACTIVE",
        verifiedById: agency.id,
        verifiedAt: new Date(),
      },
    });
  } else {
    await prisma.hazardZone.create({
      data: {
        name: "Zona Bahaya Merapi Demo",
        volcanoCode: "MERAPI",
        geometryGeoJson: zoneGeometry,
        sourceAuthority: "BPBD DIY",
        sourceTitle: "Peta Zona Bahaya Merapi",
        sourceUrl: "https://bpbd.jogjaprov.go.id/",
        status: "ACTIVE",
        createdById: agency.id,
        verifiedById: agency.id,
        verifiedAt: new Date(),
      },
    });
  }

  const existingPoint = await prisma.evacuationPoint.findFirst({
    where: { name: "Gedung Serbaguna Merapi" },
  });
  if (existingPoint) {
    await prisma.evacuationPoint.update({
      where: { id: existingPoint.id },
      data: {
        address: "Jl. Kaliurang KM 12, Sleman",
        latitude: -7.46,
        longitude: 110.43,
        capacity: 1000,
        status: "OPEN",
      },
    });
  } else {
    await prisma.evacuationPoint.create({
      data: {
        name: "Gedung Serbaguna Merapi",
        address: "Jl. Kaliurang KM 12, Sleman",
        latitude: -7.46,
        longitude: 110.43,
        capacity: 1000,
        status: "OPEN",
        createdById: agency.id,
      },
    });
  }

  const existingNeed = await prisma.aidNeed.findFirst({
    where: { item: "Makanan Siap Saji" },
  });
  if (existingNeed) {
    await prisma.aidNeed.update({
      where: { id: existingNeed.id },
      data: {
        description: "Paket makanan siap saji untuk pengungsi.",
        quantity: 1450,
        allocated: 900,
        fulfilled: 700,
        unit: "paket",
        status: "OPEN",
        priority: "HIGH",
      },
    });
  } else {
    await prisma.aidNeed.create({
      data: {
        item: "Makanan Siap Saji",
        description: "Paket makanan siap saji untuk pengungsi.",
        quantity: 1450,
        allocated: 900,
        fulfilled: 700,
        unit: "paket",
        status: "OPEN",
        priority: "HIGH",
        createdById: agency.id,
      },
    });
  }

  const existingArticle = await prisma.educationArticle.findFirst({
    where: { title: "Panduan Isi Tas Siaga Bencana" },
  });
  if (existingArticle) {
    await prisma.educationArticle.update({
      where: { id: existingArticle.id },
      data: {
        category: "Kesiapsiagaan",
        content:
          "Siapkan air minum, makanan tahan lama, masker N95, senter, P3K, peluit, uang tunai, dan dokumen penting.",
        published: true,
        publishedAt: new Date(),
      },
    });
  } else {
    await prisma.educationArticle.create({
      data: {
        title: "Panduan Isi Tas Siaga Bencana",
        category: "Kesiapsiagaan",
        content:
          "Siapkan air minum, makanan tahan lama, masker N95, senter, P3K, peluit, uang tunai, dan dokumen penting.",
        published: true,
        publishedAt: new Date(),
        createdById: agency.id,
      },
    });
  }

  await prisma.alert.upsert({
    where: {
      sourceEndpoint_sourceHash_volcanoCode: {
        sourceEndpoint: "/api/v2/volcano/list/status",
        sourceHash: "0".repeat(64),
        volcanoCode: "MERAPI",
      },
    },
    create: {
      volcanoCode: "MERAPI",
      sourceEndpoint: "/api/v2/volcano/list/status",
      sourceHash: "0".repeat(64),
      officialSourceUrl: "https://www.esdm.go.id/",
      officialRecommendation:
        "Tetap tenang, ikuti arahan BPBD dan PVMBG, serta hindari radius bahaya.",
      title: "Status Gunung Merapi masih Waspada",
      body: "Aktivitas Gunung Merapi meningkat. Ikuti arahan resmi.",
      level: "WATCH",
      status: "ACTIVE",
      createdById: agency.id,
      activatedAt: new Date(),
    },
    update: {
      officialRecommendation:
        "Tetap tenang, ikuti arahan BPBD dan PVMBG, serta hindari radius bahaya.",
      title: "Status Gunung Merapi masih Waspada",
      body: "Aktivitas Gunung Merapi meningkat. Ikuti arahan resmi.",
      level: "WATCH",
      status: "ACTIVE",
      activatedAt: new Date(),
    },
  });

  const existingNotification = await prisma.notification.findFirst({
    where: {
      userId: citizen.id,
      title: "Peringatan Dini Merapi",
    },
  });
  if (existingNotification) {
    await prisma.notification.update({
      where: { id: existingNotification.id },
      data: {
        body: "Aktivitas Gunung Merapi meningkat. Periksa status peringatan.",
        status: "SENT",
        readAt: null,
      },
    });
  } else {
    await prisma.notification.create({
      data: {
        userId: citizen.id,
        title: "Peringatan Dini Merapi",
        body: "Aktivitas Gunung Merapi meningkat. Periksa status peringatan.",
        status: "SENT",
      },
    });
  }

  console.log(
    "Demo accounts ready:",
    demoAccounts.map(({ email, role }) => `${email} (${role})`).join(", "),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
