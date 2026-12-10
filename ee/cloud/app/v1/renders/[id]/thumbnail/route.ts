import { getSql } from "@/db/client.mjs";
import { getObject } from "@/lib/storage.mjs";
import { errorResponse } from "@/lib/http.mjs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const [job] = await getSql()`SELECT thumbnail_storage_key FROM render_jobs WHERE id = ${id} LIMIT 1`;
    if (!job?.thumbnail_storage_key) return new Response("Not found", { status: 404 });
    const bytes = await getObject(job.thumbnail_storage_key);
    return new Response(bytes, {
      status: 200,
      headers: { "Content-Type": "image/jpeg", "Content-Length": String(bytes.length), "Cache-Control": "private, max-age=3600", "X-Robots-Tag": "noindex, nofollow" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
