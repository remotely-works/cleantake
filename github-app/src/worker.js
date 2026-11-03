import { createHmac, sign, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";

const greeting = "hello world from cleantake";
const commentBody = `${greeting}\n\n<!-- cleantake:hello-world -->`;
const maxBodyBytes = 1024 * 1024;

function validSignature(body, signature, secret) {
  if (!/^sha256=[a-f0-9]{64}$/.test(signature ?? "")) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"));
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks, length);
    length += value.byteLength;
    if (length > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(Buffer.from(value));
  }
}

function appJwt(env) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    iat: now - 60,
    exp: now + 540,
    iss: env.GITHUB_APP_ID,
  })).toString("base64url");
  const input = `${header}.${payload}`;
  const signature = sign("RSA-SHA256", Buffer.from(input), env.GITHUB_APP_PRIVATE_KEY);
  return `${input}.${signature.toString("base64url")}`;
}

async function github(path, token, signal, body) {
  const response = await fetch(`https://api.github.com${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "cleantake-github-app",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
    redirect: "manual",
  });
  if (!response.ok) throw new Error(`GitHub ${response.status} at ${path}`);
  return response.json();
}

async function greetPullRequest(payload, env) {
  const signal = AbortSignal.timeout(8000);
  const { token } = await github(
    `/app/installations/${payload.installation.id}/access_tokens`,
    appJwt(env),
    signal,
    { repository_ids: [payload.repository.id], permissions: { pull_requests: "write" } },
  );
  const [owner, repo] = payload.repository.full_name.split("/").map(encodeURIComponent);
  const path = `/repos/${owner}/${repo}/issues/${payload.number}/comments`;
  for (let page = 1; ; page += 1) {
    const comments = await github(`${path}?per_page=100&page=${page}`, token, signal);
    if (comments.some(comment =>
      comment.performed_via_github_app?.id === Number(env.GITHUB_APP_ID)
      && comment.body === commentBody
    )) return "already greeted";
    if (comments.length < 100) break;
  }
  await github(path, token, signal, { body: commentBody });
  return "greeted";
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/health" && request.method === "GET") {
      return Response.json({ app: "cleantake", status: "ok" });
    }
    if (path !== "/webhooks/github") return new Response("not found", { status: 404 });
    if (request.method !== "POST") {
      return new Response("method not allowed", { status: 405, headers: { Allow: "POST" } });
    }
    if (!env.GITHUB_WEBHOOK_SECRET) return new Response("app not configured", { status: 503 });
    const body = await readBody(request);
    if (body === null) return new Response("payload too large", { status: 413 });
    if (!validSignature(body, request.headers.get("x-hub-signature-256"), env.GITHUB_WEBHOOK_SECRET)) {
      return new Response("invalid signature", { status: 401 });
    }
    let payload;
    try {
      payload = JSON.parse(body.toString("utf8"));
    } catch {
      return new Response("invalid JSON", { status: 400 });
    }
    if (!payload || typeof payload !== "object") return new Response("invalid payload", { status: 400 });
    const event = request.headers.get("x-github-event");
    if (event === "ping") return new Response("pong");
    if (event !== "pull_request" || payload.action !== "opened") {
      return new Response("ignored", { status: 200 });
    }
    if (typeof payload.repository?.full_name !== "string"
      || !/^[^/]+\/[^/]+$/.test(payload.repository.full_name)) {
      return new Response("invalid repository payload", { status: 400 });
    }
    const repositories = (env.ALLOWED_REPOSITORIES ?? "").split(",").map(repo => repo.trim().toLowerCase()).filter(Boolean);
    if (!repositories.includes(payload.repository?.full_name?.toLowerCase())) {
      return new Response("repository not enabled", { status: 200 });
    }
    if (!Number.isSafeInteger(payload.installation?.id) || payload.installation.id <= 0
      || !Number.isSafeInteger(payload.repository?.id) || payload.repository.id <= 0
      || !Number.isSafeInteger(payload.number) || payload.number <= 0
      || !payload.pull_request || payload.pull_request.number !== payload.number) {
      return new Response("invalid pull request payload", { status: 400 });
    }
    if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY) {
      return new Response("app not configured", { status: 503 });
    }
    try {
      return new Response(await greetPullRequest(payload, env));
    } catch (error) {
      console.error("Cleantake greeting failed:", error.name);
      return new Response("greeting failed; redeliver this webhook after recovery", { status: 502 });
    }
  },
};
