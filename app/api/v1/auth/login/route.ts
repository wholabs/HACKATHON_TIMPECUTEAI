import { z } from "zod";
import { isSameOriginRequest, parseJson } from "@/lib/api-utils";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSession,
  recordLoginFailure,
  sessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

const loginSchema = z
  .object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(72),
  })
  .strict();

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ message: "Origin tidak diizinkan." }, { status: 403 });
  }

  const parsed = await parseJson(request, loginSchema);
  if ("response" in parsed) return parsed.response;

  const email = parsed.data.email.toLowerCase();
  if (await checkLoginRateLimit(email)) {
    return Response.json(
      { message: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." },
      { status: 429 },
    );
  }

  const user = await getPrisma().user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      passwordHash: true,
    },
  });
  const validPassword = await verifyPassword(
    parsed.data.password,
    user?.passwordHash ?? null,
  );
  if (!user || !user.isActive || !validPassword) {
    await recordLoginFailure(email);
    return Response.json({ message: "Email atau kata sandi tidak valid." }, { status: 401 });
  }

  await clearLoginRateLimit(email);
  const session = await createSession(user.id);
  return Response.json(
    {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    },
    { headers: { "Set-Cookie": sessionCookie(session.token, session.expiresAt) } },
  );
}
