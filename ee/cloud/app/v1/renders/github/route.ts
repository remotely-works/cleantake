import { createHash, timingSafeEqual } from "node:crypto";
import { getSql } from "@/db/client.mjs";
import { publicOrigin } from "@/lib/auth.mjs";
import { syncGithubRender } from "@/lib/github-renders.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  const secret = process.env.CLOUD_SYNC_SECRET;
  if (!secret) return jsonResponse({ error: "Renderer sync is not configured" }, 503);
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(request.headers.get("authorization") || ""), digest(`Bearer ${secret}`))) {
    return jsonResponse({ error: "Unauthorized renderer" }, 401);
  }
  try {
    return jsonResponse(await syncGithubRender(getSql(), await request.json(), { origin: publicOrigin(request), fetchImpl: fetch }));
  } catch (error) {
    return errorResponse(error);
  }
}
