import { sign } from "node:crypto";
import { Buffer } from "node:buffer";

export function appJwt(env) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ iat: now - 60, exp: now + 540, iss: env.GITHUB_APP_ID })).toString("base64url");
  const input = `${header}.${payload}`;
  return `${input}.${sign("RSA-SHA256", Buffer.from(input), env.GITHUB_APP_PRIVATE_KEY).toString("base64url")}`;
}

export async function github(path, token, signal, body, method = body === undefined ? "GET" : "POST") {
  const response = await fetch(`https://api.github.com${path}`, {
    method, headers: {
      Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`,
      "Content-Type": "application/json", "User-Agent": "cleantake-github-app", "X-GitHub-Api-Version": "2022-11-28",
    },
    body: body === undefined ? undefined : JSON.stringify(body), signal, redirect: "manual",
  });
  if (!response.ok) throw new Error(`GitHub HTTP ${response.status} at ${path}`);
  return response.json();
}

export async function installationToken(job, env, signal) {
  const result = await github(`/app/installations/${job.installationId}/access_tokens`, appJwt(env), signal, { repository_ids: [job.repositoryId], permissions: { pull_requests: "write" } });
  return result.token;
}

export async function publishJob(job, env) {
  const signal = AbortSignal.timeout(10000);
  const token = await installationToken(job, env, signal);
  const pr = await github(`/repos/${job.repository}/pulls/${job.number}`, token, signal);
  if (pr.head.sha !== job.headSha) throw new Error("The PR head changed before publication. Do not present this draft as the latest change.");
  const marker = "<!-- cleantake:video -->";
  const body = job.status === "ready"
    ? `${marker}\n### PR video draft\n[Watch the one-minute video](${job.watchUrl})\n\nJan narration · Light theme · No music\n\nSource: \`${job.headSha.slice(0, 12)}\`. This signed viewing link expires ${new Date(job.result.expiresAt).toISOString().slice(0, 10)}. Anyone holding the link can view it until expiry.`
    : `${marker}\n### PR video queued\nJan's Mac will produce a one-minute narrated draft of commit \`${job.headSha.slice(0, 12)}\`. The job waits while the Mac is offline.`;
  const path = `/repos/${job.repository}/issues/${job.number}/comments`;
  for (let page = 1; ; page += 1) {
    const comments = await github(`${path}?per_page=100&page=${page}`, token, signal);
    const previous = comments.find(comment => comment.performed_via_github_app?.id === Number(env.GITHUB_APP_ID) && comment.body?.includes(marker));
    if (previous) return github(`/repos/${job.repository}/issues/comments/${previous.id}`, token, signal, { body }, "PATCH");
    if (comments.length < 100) break;
  }
  return github(path, token, signal, { body });
}
