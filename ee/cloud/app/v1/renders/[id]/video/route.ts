import { getSql } from "@/db/client.mjs";
import { authenticateRequest } from "@/lib/auth.mjs";
import { isSharedPrVideo } from "@/lib/slack-player.mjs";
import { videoResponse } from "@/lib/storage.mjs";
import { errorResponse } from "@/lib/http.mjs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const sql = getSql();
    const viewer = await authenticateRequest(request, sql);
    const [job] = await sql`SELECT org_id, pr_number, renderer_job_id, audit_json, status, slack_message_ts, output_storage_key FROM render_jobs WHERE id = ${id}`;
    if (!job?.output_storage_key || (viewer?.org_id !== job.org_id && !isSharedPrVideo(job))) {
      return new Response("Not found", { status: 404 });
    }
    return await videoResponse(job.output_storage_key, request);
  } catch (error) {
    return errorResponse(error);
  }
}
