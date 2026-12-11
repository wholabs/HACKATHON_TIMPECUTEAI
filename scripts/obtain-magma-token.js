/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");

const projectDirectory =
  path.basename(process.cwd()) === "HACKATHON_TIMPECUTEAI"
    ? process.cwd()
    : path.join(process.cwd(), "HACKATHON_TIMPECUTEAI");
const envPath = path.join(projectDirectory, ".env");
const env = fs.readFileSync(envPath, "utf8");
const value = (name) =>
  env.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1] ?? "";

const appId = value("MAGMA_APP_ID");
const secretKey = value("MAGMA_SECRET_KEY");
const apiBaseUrl = value("MAGMA_API_BASE_URL");
const intervalMs = 5 * 60 * 1000;
const deadline = Date.now() + 2 * 60 * 60 * 1000;

function existingTokenIsUsable() {
  const token = value("MAGMA_ACCESS_TOKEN").trim();
  if (!token) return false;

  const payload = token.split(".")[1];
  if (!payload) return true;

  try {
    const decoded = JSON.parse(
      Buffer.from(
        payload.replace(/-/g, "+").replace(/_/g, "/"),
        "base64",
      ).toString("utf8"),
    );
    return !(decoded.exp && decoded.exp * 1000 <= Date.now());
  } catch {
    return true;
  }
}

function setEnvValue(source, name, nextValue) {
  const line = `${name}=${nextValue}`;
  return source.match(new RegExp(`^${name}=.*$`, "m"))
    ? source.replace(new RegExp(`^${name}=.*$`, "m"), line)
    : `${source.trimEnd()}\n${line}\n`;
}

async function tryLogin() {
  const query = new URLSearchParams({
    app_id: appId,
    secret_key: secretKey,
  });
  const response = await fetch(
    `${apiBaseUrl.replace(/\/+$/, "")}/api/login/stakeholder?${query}`,
    {
      method: "POST",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "User-Agent": "KENTONG-MAGMA-Sync/1.0",
      },
      signal: AbortSignal.timeout(15_000),
    },
  );
  const rawBody = await response.text();
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    body = undefined;
  }

  if (response.ok && typeof body?.token === "string") {
    let source = fs.readFileSync(envPath, "utf8");
    source = setEnvValue(source, "MAGMA_ACCESS_TOKEN", body.token);
    if (typeof body.expired_at === "string") {
      source = setEnvValue(
        source,
        "MAGMA_ACCESS_TOKEN_EXPIRES_AT",
        body.expired_at,
      );
    }
    fs.writeFileSync(envPath, source);
    console.log("MAGMA_ACCESS_TOKEN stored in .env");
    return true;
  }

  const wafBlocked =
    response.status === 403 &&
    (rawBody.includes("Request Rejected") ||
      rawBody.includes("aktivitas mencurigakan"));
  if (wafBlocked) {
    throw new Error(
      "MAGMA WAF memblokir IP publik saat ini. Ganti IP melalui restart router/mobile hotspot/VPN, atau minta whitelist IP dari administrator MAGMA. Jangan lanjutkan retry sampai IP berubah.",
    );
  }

  console.log(
    `MAGMA login not ready (${response.status}); retrying in 5 minutes.`,
  );
  return false;
}

async function main() {
  if (!appId || !secretKey || !apiBaseUrl) {
    throw new Error("MAGMA credentials are missing.");
  }

  if (existingTokenIsUsable()) {
    console.log("MAGMA_ACCESS_TOKEN already configured and usable.");
    return;
  }

  while (Date.now() < deadline) {
    if (await tryLogin()) return;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error("MAGMA login cooldown did not reset within 2 hours.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
