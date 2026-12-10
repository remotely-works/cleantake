import { getSql } from "@/db/client.mjs";
import { authenticateRequest } from "@/lib/auth.mjs";
import { getObject } from "@/lib/storage.mjs";
import { errorResponse } from "@/lib/http.mjs";

export async function GET(request: Request, context: { params: Promise<{ id: string; sha: string }> }) {
  try {
    const { id, sha } = await context.params;
    const sql = getSql();
    const [sb] = await sql`SELECT org_id FROM storyboards WHERE id = ${id} OR slug = ${id} LIMIT 1`;
    if (!sb) return new Response("Not found", { status: 404 });
    const viewer = await authenticateRequest(request, sql);
    if (!viewer || viewer.org_id !== sb.org_id) return new Response("Not found", { status: 404 });
    const [blob] = await sql`SELECT storage_key, content_type FROM storyboard_blobs WHERE org_id = ${sb.org_id} AND sha256 = ${sha} LIMIT 1`;
    if (!blob) return new Response("Not found", { status: 404 });
    const bytes = await getObject(blob.storage_key);
    return new Response(bytes, {
      status: 200,
      headers: { "Content-Type": blob.content_type || "image/png", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
