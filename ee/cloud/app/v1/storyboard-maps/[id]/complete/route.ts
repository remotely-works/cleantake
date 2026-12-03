import { getSql } from "@/db/client.mjs";
import { publicOrigin } from "@/lib/auth.mjs";
import { completeStoryboardMap } from "@/lib/storyboard-maps.mjs";
import { isWorkerRequest } from "@/lib/worker-auth.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    if (!isWorkerRequest(request)) return jsonResponse({ error: "Unauthorized worker callback" }, 401);
    const { id } = await context.params;
    const { job, storyboard } = await completeStoryboardMap(getSql(), id, await request.json(), { origin: publicOrigin(request) });
    return jsonResponse({ ok: true, status: job.status, storyboard_url: storyboard?.url || null }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
