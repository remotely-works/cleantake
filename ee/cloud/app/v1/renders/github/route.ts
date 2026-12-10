import { getSql } from "@/db/client.mjs";
import { publicOrigin } from "@/lib/auth.mjs";
import { refuseRenderer, syncGithubRender } from "@/lib/github-renders.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  const refusal = refuseRenderer(request);
  if (refusal) return refusal;
  try {
    return jsonResponse(await syncGithubRender(getSql(), await request.json(), { origin: publicOrigin(request), fetchImpl: fetch }));
  } catch (error) {
    return errorResponse(error);
  }
}
