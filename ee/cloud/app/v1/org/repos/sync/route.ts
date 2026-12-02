import { getSql } from "@/db/client.mjs";
import { requireAuth } from "@/lib/auth.mjs";
import { fetchInstallationRepos, findOrgInstallationId } from "@/lib/github-app.mjs";
import { listOrgRepos, syncOrgRepos } from "@/lib/repos.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "admin" });
    const sql = getSql();
    const [org] = await sql`SELECT github_org, github_installation_id FROM orgs WHERE id = ${ctx.org_id} LIMIT 1`;
    let installationId = org?.github_installation_id;
    if (!installationId && org?.github_org) {
      installationId = await findOrgInstallationId(org.github_org);
      if (installationId) {
        await sql`UPDATE orgs SET github_installation_id = ${installationId}, updated_at = NOW() WHERE id = ${ctx.org_id}`;
      }
    }
    if (!installationId) {
      return jsonResponse({ error: `Install the CleanTake Cloud GitHub App on the ${org?.github_org || "target"} organization first.` }, 400);
    }
    const ghRepos = await fetchInstallationRepos(installationId);
    const prefix = org?.github_org ? `${org.github_org.toLowerCase()}/` : null;
    const scoped = prefix ? ghRepos.filter((r) => String(r.full_name || "").toLowerCase().startsWith(prefix)) : ghRepos;
    const synced = await syncOrgRepos(sql, ctx.org_id, scoped);
    return jsonResponse({ ...synced, repositories: await listOrgRepos(sql, ctx.org_id) }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
