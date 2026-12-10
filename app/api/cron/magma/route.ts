import { timingSafeEqual } from "node:crypto";
import { synchronizeMagma } from "@/lib/magma/sync";

function hasValidSecret(request: Request, expected: string) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;

  const provided = Buffer.from(authorization.slice("Bearer ".length));
  const configured = Buffer.from(expected);
  return (
    provided.length === configured.length &&
    timingSafeEqual(provided, configured)
  );
}

export async function POST(request: Request) {
  const secret = process.env.MAGMA_SYNC_SECRET;
  if (!secret) {
    return Response.json(
      { message: "MAGMA_SYNC_SECRET belum dikonfigurasi di environment server." },
      { status: 503 },
    );
  }
  if (!hasValidSecret(request, secret)) {
    return Response.json({ message: "Tidak terautentikasi." }, { status: 401 });
  }

  try {
    const result = await synchronizeMagma();
    if (result.status === "already-running") {
      return Response.json(result, { status: 409 });
    }
    return Response.json(result, {
      status: result.status === "FAILED" ? 502 : 200,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Sinkronisasi MAGMA gagal.";
    return Response.json({ message }, { status: 502 });
  }
}
