import { getSql } from "@/db/client.mjs";
import { authenticateRequest } from "@/lib/auth.mjs";
import { getObject } from "@/lib/storage.mjs";
import { errorResponse } from "@/lib/http.mjs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const sql = getSql();
    const viewer = await authenticateRequest(request, sql);
    if (!viewer) return new Response("Not found", { status: 404 });
    const [job] = await sql`SELECT output_storage_key FROM render_jobs WHERE id = ${id} AND org_id = ${viewer.org_id} LIMIT 1`;
    if (!job?.output_storage_key) return new Response("Not found", { status: 404 });
    const bytes = await getObject(job.output_storage_key);
    return new Response(bytes, {
      status: 200,
      headers: { "Content-Type": "video/mp4", "Content-Length": String(bytes.length), "Cache-Control": "private, max-age=3600" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
