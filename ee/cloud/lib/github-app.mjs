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

/** Mint a short-lived GitHub App installation token for a specific installation ID. */
export async function createInstallationToken(installationId, { repositories, permissions } = {}, fetchImpl = fetch) {
  const jwt = createAppJwt();
  const body = {};
  if (repositories?.length) body.repositories = repositories;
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
  return data.token;
}

/** Find the GitHub App installation (`{ id, repository_selection }`) matching a GitHub organization login. */
export async function findOrgInstallation(githubOrg, fetchImpl = fetch) {
  const jwt = createAppJwt();
  const res = await fetchImpl("https://api.github.com/app/installations?per_page=100", {
    headers: {
      Authorization: `Bearer ${jwt}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "cleantake-cloud",
    },
  });
  const installs = await res.json();
  if (!res.ok || !Array.isArray(installs)) return null;
  const target = String(githubOrg || "").toLowerCase();
  const match = installs.find((i) => String(i.account?.login || "").toLowerCase() === target);
  return match ? { id: match.id, repository_selection: match.repository_selection || "selected" } : null;
}

export async function findOrgInstallationId(githubOrg, fetchImpl = fetch) {
  const found = await findOrgInstallation(githubOrg, fetchImpl);
  return found?.id || null;
}

/** Paginate every repository accessible to the GitHub App installation. */
export async function fetchInstallationRepos(installationId, fetchImpl = fetch) {
  const token = await createInstallationToken(installationId, {}, fetchImpl);
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const res = await fetchImpl(`https://api.github.com/installation/repositories?per_page=100&page=${page}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "cleantake-cloud",
      },
    });
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(`GitHub list repositories failed (${res.status}): ${data.message || "unknown"}`), { status: 502 });
    const batch = data.repositories || [];
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

/** List the file paths a pull request changed (up to 3,000, GitHub's limit). */
export async function fetchPullRequestFiles(installationId, fullName, number, fetchImpl = fetch) {
  const repoName = String(fullName).split("/").pop();
  const token = await createInstallationToken(installationId, { repositories: [repoName], permissions: { pull_requests: "read" } }, fetchImpl);
  const files = [];
  for (let page = 1; page <= 30; page++) {
    const res = await fetchImpl(`https://api.github.com/repos/${fullName}/pulls/${number}/files?per_page=100&page=${page}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "cleantake-cloud" },
    });
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(`GitHub list PR files failed (${res.status}): ${data.message || "unknown"}`), { status: 502 });
    for (const file of data) {
      files.push(file.filename);
      if (file.previous_filename) files.push(file.previous_filename);
    }
    if (data.length < 100) break;
  }
  return files;
}
