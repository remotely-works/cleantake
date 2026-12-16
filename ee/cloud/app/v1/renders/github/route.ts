import { getSql } from "@/db/client.mjs";
import { publicOrigin } from "@/lib/auth.mjs";
import { refuseRenderer, rendererSchedules, syncGithubRender } from "@/lib/github-renders.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request) {
  const refusal = refuseRenderer(request);
  if (refusal) return refusal;
  try {
    const params = new URL(request.url).searchParams;
    const rows = await rendererSchedules(getSql(), params.getAll("repo"), params.get("due"));
    const schedules = rows.filter(row => !params.has("due") || row.enabled)
      .map(({ org_id, ...schedule }) => schedule);
    return Response.json({ schedules }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const refusal = refuseRenderer(request);
  if (refusal) return refusal;
  try {
    return jsonResponse(await syncGithubRender(getSql(), await request.json(), { origin: publicOrigin(request), fetchImpl: fetch }));
  } catch (error) {
    return errorResponse(error);
  }
}
