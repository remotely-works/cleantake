import { getSql } from "@/db/client.mjs";
import { publicOrigin } from "@/lib/auth.mjs";
import { completeRenderJob } from "@/lib/renders.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    if (process.env.WORKER_SECRET) {
      const auth = request.headers.get("authorization") || "";
      if (auth !== `Bearer ${process.env.WORKER_SECRET}`) {
        return jsonResponse({ error: "Unauthorized worker callback" }, 401);
      }
    }
    const { id } = await context.params;
    const body = await request.json();
    if (!body?.video_base64) return jsonResponse({ error: "video_base64 is required" }, 400);
    const res = await completeRenderJob(getSql(), id, {
      videoBuffer: Buffer.from(body.video_base64, "base64"),
      thumbnailBuffer: body.thumbnail_base64 ? Buffer.from(body.thumbnail_base64, "base64") : null,
      durationSeconds: body.duration_seconds || 30,
      width: body.width || 1920,
      height: body.height || 1080,
      audit: body.audit || { ok: true },
      origin: publicOrigin(request),
    });
    return jsonResponse({ ok: true, id: res.job.id, sha256: res.job.output_sha256, slack: res.slack }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
