import { createSign } from "node:crypto";

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

function normalizePem(raw) {
  let value = String(raw || "").trim();
  if (value.startsWith('"') && value.endsWith('"')) {
    try { value = JSON.parse(value); } catch {}
  }
  return value.replace(/\\n/g, "\n");
}

/** Mint a 9-minute RS256 JWT for the configured GitHub App (`GITHUB_APP_ID` + `GITHUB_APP_PRIVATE_KEY`). */
export function createAppJwt() {
  const appId = process.env.GITHUB_APP_ID;
  const pem = normalizePem(process.env.GITHUB_APP_PRIVATE_KEY);
  if (!appId || !pem) {
    throw Object.assign(new Error("GitHub App credentials (GITHUB_APP_ID / GITHUB_APP_PRIVATE_KEY) are not configured."), { status: 503 });
  }
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: String(appId) }));
  const data = `${header}.${payload}`;
  const sig = createSign("RSA-SHA256").update(data).sign(pem, "base64url");
  return `${data}.${sig}`;
}

const publicRepositories = new Map([
  ["remotely-works/cleantake", 1414691561],
  ["jcllobet/nanoframes", 1479964837],
]);

export function eligibleRepository(repo) {
  return repo?.fork === false && Number.isSafeInteger(repo.id) && repo.id > 0
    && (repo.private === true || (repo.private === false && publicRepositories.get(repo.full_name?.toLowerCase()) === repo.id));
}

/** Restrict render tokens to the requested repository and verify GitHub's grant before returning it. */
export async function createInstallationToken(installationId, { repository, repositoryId, permissions } = {}, fetchImpl = fetch) {
  const jwt = createAppJwt();
  const body = {};
  if (repository) body.repositories = [repository.split("/")[1]];
  if (permissions) body.permissions = permissions;
  const res = await fetchImpl(`https://api.github.com/app/installations/${encodeURIComponent(installationId)}/access_tokens`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwt}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "cleantake-cloud",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || !data.token) {
    throw Object.assign(new Error(`GitHub installation token failed (${res.status}): ${data.message || "unknown error"}`), { status: 502 });
  }
  if (repository) {
    const repo = data.repositories?.[0];
    if (data.repositories?.length !== 1 || !eligibleRepository(repo) || repo.full_name.toLowerCase() !== repository
      || (repositoryId !== undefined && repo.id !== repositoryId)) {
      throw Object.assign(new Error("GitHub did not grant the requested repository scope."), { status: 403 });
    }
  }
  return data.token;
}

/** Find the GitHub App installation (`{ id, repository_selection }`) matching a GitHub organization login. */
export async function findOrgInstallation(githubOrg, fetchImpl = fetch) {
  const jwt = createAppJwt();
  const target = githubOrg.toLowerCase();
  for (let page = 1; ; page++) {
    const res = await fetchImpl(`https://api.github.com/app/installations?per_page=100&page=${page}`, {
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "cleantake-cloud",
      },
    });
    const installs = await res.json();
    if (!res.ok || !Array.isArray(installs)) {
      throw Object.assign(new Error(`GitHub installation lookup failed (${res.status}). Try syncing again.`), { status: 502 });
    }
    const match = installs.find(i => i.account?.login?.toLowerCase() === target);
    if (match) return match.suspended_at ? null : { id: match.id, repository_selection: match.repository_selection || "selected" };
    if (installs.length < 100) return null;
  }
}

/** Paginate every repository accessible to the GitHub App installation. */
export async function fetchInstallationRepos(installationId, fetchImpl = fetch) {
  const token = await createInstallationToken(installationId, { permissions: { metadata: "read" } }, fetchImpl);
  const all = [];
  for (let page = 1; ; page++) {
    const res = await fetchImpl(`https://api.github.com/installation/repositories?per_page=100&page=${page}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "cleantake-cloud",
      },
    });
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(`GitHub list repositories failed (${res.status}): ${data.message || "unknown"}`), { status: 502 });
    const batch = data.repositories;
    if (!Array.isArray(batch)) throw Object.assign(new Error("GitHub returned an invalid repository list."), { status: 502 });
    all.push(...batch);
    if (batch.length < 100) {
      if (all.length !== data.total_count) throw Object.assign(new Error("The GitHub repository list changed. Sync again."), { status: 502 });
      break;
    }
  }
  return all;
}
