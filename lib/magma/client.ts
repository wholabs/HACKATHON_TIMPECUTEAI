import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import {
  decodeTokenEncryptionKey,
  decryptToken,
  encryptToken,
  getTokenExpiry,
} from "./crypto";
import {
  magmaRateLimitConfig,
  reserveMagmaRequest,
} from "./rate-limit";

const envSchema = z.object({
  appId: z.string().trim().min(1),
  secretKey: z.string().trim().min(1),
  apiBaseUrl: z
    .string()
    .url()
    .refine((value) => {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        url.hostname === "vsi.esdm.go.id" &&
        url.pathname.replace(/\/+$/, "") === "/data" &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash
      );
    }),
  tokenEncryptionKey: z.string().min(1),
});

export const magmaApiBaseUrlSchema = envSchema.shape.apiBaseUrl;

export function getMagmaApiBaseUrl(
  value =
    process.env.MAGMA_API_BASE_URL ?? "https://vsi.esdm.go.id/data",
) {
  const parsed = magmaApiBaseUrlSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      "MAGMA_API_BASE_URL harus memakai https://vsi.esdm.go.id/data.",
    );
  }
  return parsed.data.replace(/\/+$/, "");
}

const loginResponseSchema = z.object({
  token: z.string().min(1),
  expired_at: z.string().min(1),
});

const jsonSchema = z.json();

function getConfig() {
  const parsed = envSchema.safeParse({
    appId: process.env.MAGMA_APP_ID,
    secretKey: process.env.MAGMA_SECRET_KEY,
    apiBaseUrl:
      process.env.MAGMA_API_BASE_URL ?? "https://vsi.esdm.go.id/data",
    tokenEncryptionKey: process.env.MAGMA_TOKEN_ENCRYPTION_KEY,
  });

  if (!parsed.success) {
    throw new Error(
      "MAGMA_APP_ID, MAGMA_SECRET_KEY, MAGMA_API_BASE_URL, dan MAGMA_TOKEN_ENCRYPTION_KEY harus dikonfigurasi di environment server.",
    );
  }

  return {
    ...parsed.data,
    key: decodeTokenEncryptionKey(parsed.data.tokenEncryptionKey),
  };
}

async function requestNewToken(
  appId: string,
  secretKey: string,
  apiBaseUrl: string,
) {
  const query = new URLSearchParams({
    app_id: appId,
    secret_key: secretKey,
  });
  const response = await fetch(
    `${apiBaseUrl.replace(/\/+$/, "")}/api/login/stakeholder?${query}`,
    {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (response.status === 401 || response.status === 403) {
    throw new Error("Login MAGMA ditolak. Periksa kredensial dan masa aktifnya.");
  }
  if (response.status === 429) {
    const retryAfter = response.headers.get("Retry-After");
    throw new Error(
      `Batas login MAGMA tercapai${retryAfter ? `; coba lagi dalam ${retryAfter} detik` : ""}.`,
    );
  }
  if (!response.ok) {
    throw new Error(`Login MAGMA gagal (HTTP ${response.status}).`);
  }

  const parsed = loginResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("Respons login MAGMA tidak sesuai kontrak dokumentasi.");
  }

  return {
    token: parsed.data.token,
    expiresAt: getTokenExpiry(parsed.data.expired_at),
  };
}

export async function getMagmaAccessToken() {
  const configuredToken = process.env.MAGMA_ACCESS_TOKEN?.trim();
  if (configuredToken) {
    const configuredExpiry = process.env.MAGMA_ACCESS_TOKEN_EXPIRES_AT?.trim();
    if (configuredExpiry) {
      if (getTokenExpiry(configuredExpiry).getTime() > Date.now() + 60_000) {
        return configuredToken;
      }
    } else {
      const payload = configuredToken.split(".")[1];
      if (payload) {
        try {
          const decoded = JSON.parse(
            Buffer.from(
              payload.replace(/-/g, "+").replace(/_/g, "/"),
              "base64",
            ).toString("utf8"),
          ) as { exp?: number };
          if (!(decoded.exp && decoded.exp * 1000 <= Date.now() + 60_000)) {
            return configuredToken;
          }
        } catch {
          // The provider token may not be a JWT; use it as configured.
          return configuredToken;
        }
      } else {
        return configuredToken;
      }
    }
  }

  const config = getConfig();
  const prisma = getPrisma();

  await prisma.magmaAuthToken.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });

  return prisma.$transaction(
    async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "MagmaAuthToken" WHERE "id" = 1 FOR UPDATE`;
      const cached = await transaction.magmaAuthToken.findUniqueOrThrow({
        where: { id: 1 },
      });

      if (
        cached.ciphertext &&
        cached.nonce &&
        cached.authTag &&
        cached.expiresAt &&
        cached.expiresAt.getTime() > Date.now() + 60_000
      ) {
        return decryptToken(
          cached.ciphertext,
          cached.nonce,
          cached.authTag,
          config.key,
        );
      }

      if (
        cached.lastLoginAt &&
        cached.lastLoginAt.getTime() >
          Date.now() - magmaRateLimitConfig().authCooldownMs
      ) {
        throw new Error(
          "Autentikasi MAGMA sedang dalam cooldown satu jam. Gunakan token tersimpan atau coba setelah cooldown berakhir.",
        );
      }

      await transaction.magmaAuthToken.update({
        where: { id: 1 },
        data: { lastLoginAt: new Date() },
      });

      const fresh = await requestNewToken(
        config.appId,
        config.secretKey,
        config.apiBaseUrl,
      );
      const encrypted = encryptToken(fresh.token, config.key);

      await transaction.magmaAuthToken.update({
        where: { id: 1 },
        data: {
          ...encrypted,
          expiresAt: fresh.expiresAt,
          lastLoginAt: new Date(),
        },
      });

      return fresh.token;
    },
    { maxWait: 10_000, timeout: 25_000 },
  );
}

export async function fetchMagmaJson(path: string, token: string) {
  const { apiBaseUrl } = getConfig();
  await reserveMagmaRequest();
  const response = await fetch(
    `${apiBaseUrl.replace(/\/+$/, "")}${path}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (response.status === 429) {
    const retryAfter = response.headers.get("Retry-After");
    throw new Error(
      `MAGMA membalas 429 Too Many Requests${
        retryAfter ? `; Retry-After ${retryAfter}` : ""
      }.`,
    );
  }
  if (!response.ok) {
    throw new Error(`MAGMA membalas HTTP ${response.status} untuk ${path}.`);
  }

  const parsed = jsonSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error(`Respons MAGMA untuk ${path} bukan JSON yang valid.`);
  }

  return parsed.data;
}
