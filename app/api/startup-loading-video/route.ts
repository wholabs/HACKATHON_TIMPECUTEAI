import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET() {
  const video = await readFile(join(process.cwd(), "loading screen.mp4"));

  return new Response(new Uint8Array(video), {
    headers: {
      "Cache-Control": "public, max-age=3600",
      "Content-Length": String(video.byteLength),
      "Content-Type": "video/mp4",
    },
  });
}
