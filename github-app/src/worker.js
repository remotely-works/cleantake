import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { enqueueVideo, notifyJob, videoAPI } from "./video-api.mjs";
import { eligibleRepository } from "./repository.mjs";
import { triggerMention } from "./mentions.mjs";
import { runSchedules } from "./schedules.mjs";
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
      return Response.json({ app: "cleantake", status: "ok", githubAppId: env.CLOUD_APP_ID });
    }
    if (path !== "/internal/github") return new Response("not found", { status: 404 });
    if (request.method !== "POST") return new Response("method not allowed", { status: 405, headers: { Allow: "POST" } });
    if (!env.CLOUD_SYNC_SECRET || !env.CLOUD_APP_ID) return new Response("Cloud not configured", { status: 503 });
    const body = await readBody(request);
    if (body === null) return new Response("payload too large", { status: 413 });
    if (!validSignature(body, request.headers.get("x-cleantake-signature"), env.CLOUD_SYNC_SECRET)) {
      return new Response("invalid signature", { status: 401 });
    }
    let message;
    try { message = JSON.parse(body.toString("utf8")); }
    catch { return new Response("invalid JSON", { status: 400 }); }
    const { event, payload } = message ?? {};
    const repository = payload?.repository;
    const installationId = payload?.installation?.id;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repository?.full_name) || !Number.isSafeInteger(repository.id) || repository.id < 1
      || !Number.isSafeInteger(installationId) || installationId < 1) return new Response("invalid installation context", { status: 400 });
    if (!eligibleRepository(repository)) return new Response("repository not eligible");
    try {
      if (event === "issue_comment" && payload.action === "created") return await triggerMention(payload, env, ctx);
      const pr = payload.pull_request;
      if (event !== "pull_request" || !(payload.action === "opened" || (payload.action === "closed" && pr?.merged === true))) {
        return new Response("ignored");
      }
      if (!Number.isSafeInteger(payload.number) || payload.number < 1 || pr?.number !== payload.number) {
        return new Response("invalid pull request payload", { status: 400 });
      }
      if (pr.head?.repo?.full_name !== repository.full_name) return new Response("same-repository PR required");
      const queued = await enqueueVideo({
        repository: repository.full_name, repositoryId: repository.id, installationId, number: payload.number,
        headSha: pr.head.sha, baseSha: pr.base.sha, title: pr.title, author: pr.user?.login,
      }, env);
      if (!queued.ok) return queued;
      const created = queued.headers.get("x-cleantake-created") === "1";
      const job = await queued.json();
      if (created) ctx.waitUntil(notifyJob(job, env).catch(error => console.error("Cleantake queue comment failed:", error.message)));
      return Response.json({ status: job.status, jobId: job.id });
    } catch (error) {
      console.error("Cleantake PR processing failed:", error.message);
      return new Response("PR processing failed; redeliver after recovery", { status: 502 });
    }
  },
};
