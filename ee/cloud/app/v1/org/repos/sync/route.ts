import { getSql } from "@/db/client.mjs";
import { requireAuth } from "@/lib/auth.mjs";
import { fetchInstallationRepos, findOrgInstallation } from "@/lib/github-app.mjs";
import { listOrgRepos, syncOrgRepos } from "@/lib/repos.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "admin" });
    const sql = getSql();
    const [org] = await sql`SELECT github_org, github_installation_id FROM orgs WHERE id = ${ctx.org_id} LIMIT 1`;
    let installationId = org?.github_installation_id;
    let scope = null;
    if (org?.github_org) {
      const live = await findOrgInstallation(org.github_org).catch(() => null);
      if (live) {
        installationId = live.id;
        scope = live.repository_selection;
        await sql`UPDATE orgs SET github_installation_id = ${installationId}, installation_scope = ${scope}, updated_at = NOW() WHERE id = ${ctx.org_id}`;
      }
    }
    if (!installationId) {
      return jsonResponse({
        error: `No GitHub App installation found on ${org?.github_org || "this org"}. Install on All or Selected repos, or connect individual repos via per-repo webhook.`,
      }, 400);
    }
    const ghRepos = await fetchInstallationRepos(installationId);
    const prefix = org?.github_org ? `${org.github_org.toLowerCase()}/` : null;
    const scoped = prefix ? ghRepos.filter((r) => String(r.full_name || "").toLowerCase().startsWith(prefix)) : ghRepos;
    const synced = await syncOrgRepos(sql, ctx.org_id, scoped, { installationScope: scope });
    return jsonResponse({ ...synced, repositories: await listOrgRepos(sql, ctx.org_id) }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
