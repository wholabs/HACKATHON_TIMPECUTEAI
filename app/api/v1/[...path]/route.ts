import { connection } from "next/server";
import { handleKentongApi } from "@/lib/kentong-api";

type RouteContext = { params: Promise<{ path: string[] }> };

async function dispatch(request: Request, context: RouteContext) {
  await connection();
  const { path } = await context.params;
  return handleKentongApi(request, path);
}

export const GET = dispatch;
export const POST = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;
