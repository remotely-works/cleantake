import { fetchInstallationRepos, findOrgInstallation } from "./github-app.mjs";
import { syncOrgRepos } from "./repos.mjs";

const INSTALLATION_REMOVED_ACTIONS = new Set(["deleted", "suspend"]);

/**
 * Pull the org's current GitHub App repositories into Postgres.
 *
 * Returns the sync result, or `null` when the org has no live installation.
 */
export async function syncOrgFromGithub(sql, orgId, deps = {}) {
  const findInstallation = deps.findOrgInstallation || findOrgInstallation;
  const listRepos = deps.fetchInstallationRepos || fetchInstallationRepos;
  const [org] = await sql`SELECT github_org, github_installation_id FROM orgs WHERE id = ${orgId} LIMIT 1`;
  let installationId = org?.github_installation_id;
  let scope = null;
  if (org?.github_org) {
    const live = await findInstallation(org.github_org).catch(() => null);
    if (live) {
      installationId = live.id;
      scope = live.repository_selection;
      await sql`UPDATE orgs SET github_installation_id = ${installationId}, installation_scope = ${scope}, updated_at = NOW() WHERE id = ${orgId}`;
    }
  }
  if (!installationId) return null;
  const ghRepos = await listRepos(installationId);
  const prefix = org?.github_org ? `${org.github_org.toLowerCase()}/` : null;
  const scoped = prefix ? ghRepos.filter((r) => String(r.full_name || "").toLowerCase().startsWith(prefix)) : ghRepos;
  return syncOrgRepos(sql, orgId, scoped, { installationScope: scope });
}

/**
 * Apply a GitHub `installation` or `installation_repositories` webhook to the matching org.
 *
 * Approvals, repo additions and removals trigger a full resync; uninstall or suspension
 * disconnects every GitHub App repo while keeping per-repo webhook connections.
 */
export async function handleInstallationWebhook(sql, event, payload, deps = {}) {
  const login = String(payload?.installation?.account?.login || "");
  if (!login) return { ignored: true, reason: "no installation account" };
  const [org] = await sql`SELECT id FROM orgs WHERE LOWER(github_org) = LOWER(${login}) LIMIT 1`;
  if (!org) return { ignored: true, reason: `no org for ${login}` };
  if (event === "installation" && INSTALLATION_REMOVED_ACTIONS.has(payload.action)) {
    await sql`UPDATE orgs SET github_installation_id = NULL, installation_scope = NULL, updated_at = NOW() WHERE id = ${org.id}`;
    return { org_id: org.id, action: payload.action, ...(await syncOrgRepos(sql, org.id, [])) };
  }
  const synced = await syncOrgFromGithub(sql, org.id, deps);
  return { org_id: org.id, action: payload.action, ...(synced || { ignored: true, reason: "no live installation" }) };
}
