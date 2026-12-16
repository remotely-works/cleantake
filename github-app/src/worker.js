import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { enqueueVideo, notifyJob, videoAPI, videoEnabled } from "./video-api.mjs";
import { eligibleRepository } from './repository.mjs';
import { triggerMention } from "./mentions.mjs";
import { runSchedules, shouldFilmPR } from "./schedules.mjs";
export { VideoJobs } from "./jobs.mjs";
export { Renderer } from "./renderer.mjs";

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

export default {
  async scheduled(controller, env) {
    await runSchedules(env, controller.scheduledTime);
  },
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/jobs") || path.startsWith("/watch/")) return videoAPI(request, env, ctx);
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
    const automatic = event === "pull_request" && (payload.action === "opened"
      || (payload.action === "closed" && payload.pull_request?.merged === true));
    if (!automatic && !(event === "issue_comment" && payload.action === "created")) {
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
      || !Number.isSafeInteger(payload.repository?.id) || payload.repository.id <= 0) return new Response("invalid installation context", { status: 400 });
    if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY) return new Response("app not configured", { status: 503 });
    if (event === "issue_comment") {
      try { return await triggerMention(payload, env, ctx); }
      catch (error) { console.error("Cleantake manual trigger failed:", error.message); return new Response("manual trigger failed; redeliver after recovery", { status: 502 }); }
    }
    if (!Number.isSafeInteger(payload.number) || payload.number <= 0
      || !payload.pull_request || payload.pull_request.number !== payload.number) {
      return new Response("invalid pull request payload", { status: 400 });
    }
    try {
      if (videoEnabled(payload.repository.full_name, env)) {
        const pr = payload.pull_request;
        if (!eligibleRepository(payload.repository) || pr.head?.repo?.full_name !== payload.repository.full_name) return new Response("Eligible same-repository PR required");
        if (!await shouldFilmPR(env, payload.repository.full_name, payload.action)) return new Response("Not scheduled for this event");
        const queued = await enqueueVideo({
          repository: payload.repository.full_name, repositoryId: payload.repository.id,
          installationId: payload.installation.id, number: payload.number,
          headSha: pr.head.sha, baseSha: pr.base.sha, title: pr.title, author: pr.user?.login,
        }, env);
        if (!queued.ok) return queued;
        const created = queued.headers.get("x-cleantake-created") === "1";
        const job = await queued.json();
        if (created) ctx.waitUntil(notifyJob(job, env).catch(error => console.error("Cleantake queue comment failed:", error.message)));
        return Response.json({ status: job.status, jobId: job.id });
      }
      return new Response("video production not enabled");
    } catch (error) {
      console.error("Cleantake PR processing failed:", error.message);
      return new Response("PR processing failed; redeliver this webhook after recovery", { status: 502 });
    }
  },
};
