import { getSql } from "@/db/client.mjs";
import { publicOrigin, requireAuth } from "@/lib/auth.mjs";
import { createRenderJob } from "@/lib/renders.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const jobs = await getSql()`
      SELECT j.*, r.full_name AS repo_full_name
      FROM render_jobs j
      LEFT JOIN repositories r ON r.id = j.repository_id
      WHERE j.org_id = ${ctx.org_id}
      ORDER BY j.created_at DESC
      LIMIT 50
    `;
    return jsonResponse({ renders: jobs }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "creator" });
    const body = await request.json();
    const res = await createRenderJob(getSql(), ctx, body, { origin: publicOrigin(request) });
    return jsonResponse(res, 202);
  } catch (error) {
    return errorResponse(error);
  }
}
