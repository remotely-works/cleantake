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
        error: org?.github_org
          ? `Install or resume the CleanTake Cloud GitHub App for ${org.github_org}, then sync again.`
          : "Ask a CleanTake administrator to link this workspace to its GitHub organization before syncing.",
      }, 400);
    }
    return jsonResponse({ ...synced, repositories: await listOrgRepos(sql, ctx.org_id) }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
