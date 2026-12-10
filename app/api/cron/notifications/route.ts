import { matchesSecret } from "@/lib/auth";
import { dispatchPendingNotifications } from "@/lib/notifications";

export async function POST(request: Request) {
  const expected = process.env.NOTIFICATION_SYNC_SECRET;
  if (!expected) {
    return Response.json(
      { message: "NOTIFICATION_SYNC_SECRET belum dikonfigurasi." },
      { status: 503 },
    );
  }
  const authorization = request.headers.get("authorization");
  if (
    !authorization?.startsWith("Bearer ") ||
    !matchesSecret(authorization.slice("Bearer ".length), expected)
  ) {
    return Response.json({ message: "Tidak terautentikasi." }, { status: 401 });
  }

  try {
    const result = await dispatchPendingNotifications();
    return Response.json(result, {
      status: result.status === "already-running" ? 409 : 200,
    });
  } catch {
    return Response.json(
      { message: "Pengiriman notifikasi gagal. Periksa konfigurasi dan status provider push." },
      { status: 502 },
    );
  }
}
