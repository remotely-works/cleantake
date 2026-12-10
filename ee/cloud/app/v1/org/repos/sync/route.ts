import { getSql } from "@/db/client.mjs";
import { requireAuth } from "@/lib/auth.mjs";
import { syncOrgFromGithub } from "@/lib/org-sync.mjs";
import { listOrgRepos } from "@/lib/repos.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "admin" });
    const sql = getSql();
    const synced = await syncOrgFromGithub(sql, ctx.org_id);
    if (!synced) {
      const [org] = await sql`SELECT github_org FROM orgs WHERE id = ${ctx.org_id} LIMIT 1`;
      return jsonResponse({
        error: `No GitHub App installation found on ${org?.github_org || "this org"}. Install on All or Selected repos, or connect individual repos via per-repo webhook.`,
      }, 400);
    }
    return jsonResponse({ ...synced, repositories: await listOrgRepos(sql, ctx.org_id) }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
