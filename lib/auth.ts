import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import type { UserRole } from "@prisma/client";
import { getPrisma } from "@/lib/prisma";

export const SESSION_COOKIE = "kentong_session";
const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 10;

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  latitude: number | null;
  longitude: number | null;
  districtCode: string | null;
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function readSessionToken(request: Request) {
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));

  return cookie?.slice(SESSION_COOKIE.length + 1) || null;
}

export async function getCurrentUser(request: Request): Promise<AuthUser | null> {
  const token = readSessionToken(request);
  if (!token) return null;

  const session = await getPrisma().session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      expiresAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          latitude: true,
          longitude: true,
          districtCode: true,
        },
      },
    },
  });

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    !session.user.isActive
  ) {
    return null;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
    latitude: session.user.latitude,
    longitude: session.user.longitude,
    districtCode: session.user.districtCode,
  };
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);

  await getPrisma().session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });
  return { token, expiresAt };
}

export async function revokeSession(request: Request) {
  const token = readSessionToken(request);
  if (!token) return;

  await getPrisma().session.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export function sessionCookie(token: string, expiresAt: Date) {
  const attributes = [
    `${SESSION_COOKIE}=${token}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/",
    `Expires=${expiresAt.toUTCString()}`,
  ];
  if (process.env.NODE_ENV === "production") attributes.push("Secure");
  return attributes.join("; ");
}

export function clearedSessionCookie() {
  const attributes = [
    `${SESSION_COOKIE}=`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/",
    "Max-Age=0",
  ];
  if (process.env.NODE_ENV === "production") attributes.push("Secure");
  return attributes.join("; ");
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

let dummyHashPromise: Promise<string> | undefined;

export async function verifyPassword(
  password: string,
  passwordHash: string | null,
) {
  if (!passwordHash) {
    dummyHashPromise ??= bcrypt.hash(randomBytes(32).toString("hex"), 12);
    await bcrypt.compare(password, await dummyHashPromise);
    return false;
  }
  return bcrypt.compare(password, passwordHash);
}

function emailDigest(email: string) {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

export async function checkLoginRateLimit(email: string) {
  const row = await getPrisma().authRateLimit.findUnique({
    where: { emailHash: emailDigest(email) },
  });
  return Boolean(
    row &&
      row.windowStartedAt.getTime() > Date.now() - AUTH_WINDOW_MS &&
      row.attempts >= AUTH_MAX_ATTEMPTS,
  );
}

export async function recordLoginFailure(email: string) {
  const prisma = getPrisma();
  const emailHash = emailDigest(email);
  const now = new Date();
  const resetBefore = new Date(now.getTime() - AUTH_WINDOW_MS);

  await prisma.$executeRaw`
    INSERT INTO "AuthRateLimit" ("emailHash", "attempts", "windowStartedAt", "updatedAt")
    VALUES (${emailHash}, 1, ${now}, ${now})
    ON CONFLICT ("emailHash") DO UPDATE
      SET "attempts" = CASE
            WHEN "AuthRateLimit"."windowStartedAt" <= ${resetBefore} THEN 1
            ELSE "AuthRateLimit"."attempts" + 1
          END,
          "windowStartedAt" = CASE
            WHEN "AuthRateLimit"."windowStartedAt" <= ${resetBefore} THEN ${now}
            ELSE "AuthRateLimit"."windowStartedAt"
          END,
          "updatedAt" = ${now}
  `;
}

export async function clearLoginRateLimit(email: string) {
  await getPrisma().authRateLimit.deleteMany({
    where: { emailHash: emailDigest(email) },
  });
}

export function matchesSecret(provided: string, expected: string) {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}
