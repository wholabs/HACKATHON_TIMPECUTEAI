import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { magmaSyncEndpoints } from "@/lib/magma/sync";

const contextEndpoints = new Set([
  "/api/v2/volcano/list/status",
  "/api/v2/volcano/list/status-date",
  "/api/v2/volcano/ven/latest",
  "/api/v2/volcano/vona/latest",
  "/api/v2/geohazard-dashboard/rektek",
]);

const providerResponseSchema = z.object({
  choices: z.array(
    z.object({
      message: z.object({ content: z.string() }),
    }),
  ),
});

function compact(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return value.slice(0, 500);
  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return value;
  }
  if (depth >= 5) return "[dibatasi]";
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => compact(item, depth + 1));
  }
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 40)
        .map(([key, item]) => [key, compact(item, depth + 1)]),
    );
  }
  return null;
}

function likelyContainsPersonalData(question: string) {
  return (
    /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(question) ||
    /\b\d{16}\b/.test(question) ||
    /\+?\d[\d\s().-]{8,}\d/.test(question)
  );
}

export async function answerDisasterQuestion(question: string) {
  const providerUrl = process.env.AI_API_URL;
  const apiKey = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!providerUrl || !apiKey || !model) {
    return Response.json(
      { message: "AI Assistant belum aktif. Konfigurasi provider AI yang disetujui terlebih dahulu." },
      { status: 503 },
    );
  }
  if (likelyContainsPersonalData(question)) {
    return Response.json(
      { message: "Hapus email, nomor identitas, atau nomor telepon sebelum bertanya." },
      { status: 422 },
    );
  }

  let endpoint: URL;
  try {
    endpoint = new URL(providerUrl);
  } catch {
    return Response.json({ message: "AI_API_URL tidak valid." }, { status: 503 });
  }
  const localDevelopmentEndpoint =
    process.env.NODE_ENV !== "production" &&
    endpoint.protocol === "http:" &&
    endpoint.hostname === "localhost";
  if (endpoint.protocol !== "https:" && !localDevelopmentEndpoint) {
    return Response.json(
      { message: "AI_API_URL harus menggunakan HTTPS." },
      { status: 503 },
    );
  }

  const prisma = getPrisma();
  const [resources, zones, points, activeAlerts, articles] = await Promise.all([
    prisma.magmaResource.findMany({
      where: { endpoint: { in: [...contextEndpoints] } },
      select: { endpoint: true, payload: true, lastFetchedAt: true },
      orderBy: { lastFetchedAt: "desc" },
    }),
    prisma.hazardZone.findMany({
      where: {
        status: "ACTIVE",
        verifiedById: { not: null },
        OR: [{ sourceExpiresAt: null }, { sourceExpiresAt: { gt: new Date() } }],
      },
      select: {
        name: true,
        volcanoCode: true,
        sourceAuthority: true,
        sourceTitle: true,
        sourceUrl: true,
        sourceIssuedAt: true,
        sourceExpiresAt: true,
      },
    }),
    prisma.evacuationPoint.findMany({
      where: { status: { not: "CLOSED" } },
      select: {
        name: true,
        address: true,
        latitude: true,
        longitude: true,
        capacity: true,
        status: true,
      },
    }),
    prisma.alert.findMany({
      where: { status: "ACTIVE" },
      select: {
        volcanoCode: true,
        title: true,
        body: true,
        level: true,
        officialRecommendation: true,
        officialSourceUrl: true,
        activatedAt: true,
      },
      orderBy: { activatedAt: "desc" },
      take: 20,
    }),
    prisma.educationArticle.findMany({
      where: { published: true },
      select: { title: true, category: true, content: true, sourceUrl: true },
      orderBy: { publishedAt: "desc" },
      take: 10,
    }),
  ]);
  if (resources.length === 0) {
    return Response.json(
      { message: "Data MAGMA belum tersinkron; jawaban berbasis data belum tersedia." },
      { status: 503 },
    );
  }

  const endpointNames = new Map<string, string>(
    magmaSyncEndpoints.map(([key, path]) => [path, key]),
  );
  const context = {
    magma: resources.map((resource) => ({
      source: endpointNames.get(resource.endpoint) ?? resource.endpoint,
      endpoint: resource.endpoint,
      fetchedAt: resource.lastFetchedAt,
      stale: Date.now() - resource.lastFetchedAt.getTime() > 60 * 60 * 1000,
      data: compact(resource.payload),
    })),
    verifiedHazardZones: zones,
    evacuationPoints: points,
    activeOfficialAlerts: activeAlerts,
    publishedEducation: articles,
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          {
            role: "system",
            content:
              "Anda adalah asisten kesiapsiagaan bencana KENTONG. Gunakan hanya konteks yang diberikan. Jangan menciptakan tingkat aktivitas, zona/radius, titik evakuasi, kapasitas, atau rekomendasi. Bedakan data MAGMA aktual dari data operasional KENTONG, sebutkan bila data tidak tersedia atau sudah lama (field stale=true), dan arahkan warga untuk mengikuti instruksi resmi petugas. Jangan menganggap AI sebagai sumber instruksi evakuasi resmi.",
          },
          {
            role: "user",
            content: `Konteks terverifikasi (JSON): ${JSON.stringify(context)}\n\nPertanyaan: ${question}`,
          },
        ],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch {
    clearTimeout(timeout);
    return Response.json(
      { message: "Provider AI tidak dapat dijangkau." },
      { status: 502 },
    );
  }
  clearTimeout(timeout);
  if (!response.ok) {
    return Response.json(
      { message: "Provider AI menolak permintaan." },
      { status: 502 },
    );
  }

  let providerBody: unknown;
  try {
    providerBody = await response.json();
  } catch {
    return Response.json(
      { message: "Provider AI mengirim respons yang tidak valid." },
      { status: 502 },
    );
  }
  const parsed = providerResponseSchema.safeParse(providerBody);
  const answer = parsed.success ? parsed.data.choices[0]?.message.content : null;
  if (!answer) {
    return Response.json(
      { message: "Provider AI tidak mengembalikan jawaban yang valid." },
      { status: 502 },
    );
  }

  return Response.json({
    answer: answer.slice(0, 8000),
    sources: resources.map((resource) => ({
      endpoint: resource.endpoint,
      fetchedAt: resource.lastFetchedAt,
    })),
    disclaimer: "Jawaban AI bukan pengganti informasi resmi MAGMA/PVMBG atau instruksi petugas.",
  });
}
