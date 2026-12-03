import { getSql } from "@/db/client.mjs";
import { storeMapCapture } from "@/lib/storyboard-maps.mjs";
import { isWorkerRequest } from "@/lib/worker-auth.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    if (!isWorkerRequest(request)) return jsonResponse({ error: "Unauthorized worker callback" }, 401);
    const { id } = await context.params;
    const filename = new URL(request.url).searchParams.get("filename") || "capture.png";
    const raw = Buffer.from(await request.arrayBuffer());
    return jsonResponse(await storeMapCapture(getSql(), id, raw, filename), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
