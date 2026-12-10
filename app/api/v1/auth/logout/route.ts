import { isSameOriginRequest } from "@/lib/api-utils";
import { clearedSessionCookie, revokeSession } from "@/lib/auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ message: "Origin tidak diizinkan." }, { status: 403 });
  }
  await revokeSession(request);
  return Response.json(
    { message: "Sesi telah ditutup." },
    { headers: { "Set-Cookie": clearedSessionCookie() } },
  );
}
