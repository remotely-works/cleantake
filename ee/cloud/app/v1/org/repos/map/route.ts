import { getSql } from "@/db/client.mjs";
import { publicOrigin, requireAuth } from "@/lib/auth.mjs";
import { listOrgRepos } from "@/lib/repos.mjs";
import { startStoryboardMap } from "@/lib/storyboard-maps.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "creator" });
    const body = await request.json();
    if (!body?.repository) return jsonResponse({ error: "repository id or full_name is required" }, 400);
    const sql = getSql();
    const job = await startStoryboardMap(sql, ctx, body.repository, { origin: publicOrigin(request) });
    return jsonResponse({ job: { id: job.id, status: job.status }, repositories: await listOrgRepos(sql, ctx.org_id) }, 202);
  } catch (error) {
    return errorResponse(error);
  }
}
