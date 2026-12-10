import { z } from "zod";

export async function parseJson<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<{ data: T } | { response: Response }> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 1_000_000) {
    return {
      response: Response.json(
        { message: "Body melebihi batas 1 MB." },
        { status: 413 },
      ),
    };
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return {
      response: Response.json(
        { message: "Body JSON tidak ditemukan." },
        { status: 400 },
      ),
    };
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let input: unknown;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 1_000_000) {
        await reader.cancel();
        return {
          response: Response.json(
            { message: "Body melebihi batas 1 MB." },
            { status: 413 },
          ),
        };
      }
      chunks.push(value);
    }

    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    input = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return {
      response: Response.json({ message: "Body harus berupa JSON yang valid." }, { status: 400 }),
    };
  } finally {
    reader.releaseLock();
  }

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      response: Response.json(
        {
          message: "Validasi gagal.",
          issues: parsed.error.issues.map(({ code, path, message }) => ({
            code,
            path,
            message,
          })),
        },
        { status: 422 },
      ),
    };
  }
  return { data: parsed.data };
}

export function isSameOriginRequest(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

export function isJsonObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
