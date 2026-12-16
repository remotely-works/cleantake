import { fetchInstallationRepos, findOrgInstallation } from "./github-app.mjs";
import { syncOrgRepos } from "./repos.mjs";

async function saveSelection(sql, org, installation, repositories) {
  const scope = installation?.repository_selection ?? null;
  return sql.begin(async tx => {
    const [current] = await tx`
      UPDATE orgs SET github_installation_id = ${installation?.id ?? null}, installation_scope = ${scope}, updated_at = NOW()
      WHERE id = ${org.id} AND github_org = ${org.github_org}
        AND github_installation_id IS NOT DISTINCT FROM ${org.github_installation_id}
      RETURNING id`;
    if (!current) throw Object.assign(new Error("The GitHub installation changed. Sync again."), { status: 409 });
    return syncOrgRepos(tx, org.id, repositories, { installationScope: scope });
  });
}

/** Only a live installation for the workspace's mapped GitHub owner can supply repositories. */
export async function syncOrgFromGithub(sql, orgId, deps = {}) {
  const findInstallation = deps.findOrgInstallation || findOrgInstallation;
  const listRepos = deps.fetchInstallationRepos || fetchInstallationRepos;
  const [org] = await sql`SELECT id, github_org, github_installation_id FROM orgs WHERE id = ${orgId}`;
  if (!org?.github_org) return null;
  const live = await findInstallation(org.github_org);
  if (deps.installationId && String(live?.id) !== String(deps.installationId)) return null;
  if (!live) {
    await saveSelection(sql, org, null, []);
    return null;
  }
  const repositories = await listRepos(live.id);
  const prefix = `${org.github_org.toLowerCase()}/`;
  const scoped = repositories.filter(repo => repo.full_name.toLowerCase().startsWith(prefix));
  return saveSelection(sql, org, live, scoped);
}

export async function handleInstallationWebhook(sql, event, payload, deps = {}) {
  const login = payload.installation?.account?.login;
  if (!login) return { ignored: true, reason: "no installation account" };
  const matches = await sql`SELECT id, github_org, github_installation_id FROM orgs WHERE LOWER(github_org) = LOWER(${login})`;
  if (matches.length !== 1) return { ignored: true, reason: "no unique workspace for installation" };
  const [org] = matches;
  if (event === "installation" && ["deleted", "suspend"].includes(payload.action)) {
    if (String(org.github_installation_id) !== String(payload.installation.id)) return { ignored: true, reason: "different installation" };
    return { org_id: org.id, action: payload.action, ...(await saveSelection(sql, org, null, [])) };
  }
  const synced = await syncOrgFromGithub(sql, org.id, deps);
  return { org_id: org.id, action: payload.action, ...(synced || { ignored: true, reason: "no live installation" }) };
}
