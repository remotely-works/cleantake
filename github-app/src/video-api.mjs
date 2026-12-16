import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { jobStore } from "./jobs.mjs";
import { serveArtifact, storeArtifact, verifyArtifacts } from "./artifacts.mjs";
import { startRenderer } from "./renderer.mjs";
import { publishJob } from "./github.mjs";
import { publishVideoArtifact } from "./video-artifact.mjs";
import { publicFailure } from "../failure.mjs";
import { filmVersion, planning, fallbackPlanning } from "../profile.mjs";
import { normalizeRequest, requestProfile } from "./video-request.mjs";
import { brandProfile, cloudBrand } from "./brand.mjs";

const escaped = value => String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
export const videoEnabled = (repository, env) => (env.VIDEO_REPOSITORIES ?? "").split(",").map(value => value.trim().toLowerCase()).includes(repository.toLowerCase());
const digest = value => createHash("sha256").update(value).digest("hex");
const equal = (a, b) => { const x = Buffer.from(a ?? ""); const y = Buffer.from(b ?? ""); return x.length === y.length && timingSafeEqual(x, y); };

export async function enqueueVideo(input, env, retry = false) {
  if (!videoEnabled(input.repository, env)) throw new Error("This repository is not enabled for video production.");
  if (!Number.isSafeInteger(input.repositoryId) || !Number.isSafeInteger(input.installationId)) throw new Error("Invalid repository context.");
  if (input.recap) {
    if (!env.CLOUD_VIDEOS || !env.CLOUD_JOB_URL || !input.recap.pulls.length) throw new Error("Invalid scheduled recap.");
    const id = digest(`recap:${input.repositoryId}:${input.recap.frequency}:${input.recap.end}`);
    return jobStore(env, "/enqueue", { ...input, request: normalizeRequest(), profile: requestProfile({}), id });
  }
  if (!Number.isSafeInteger(input.number) || input.number < 1 || !/^[a-f0-9]{40}$/.test(input.headSha)) throw new Error("Invalid PR video context.");
  if (input.trigger && (!Number.isSafeInteger(input.trigger.id) || input.trigger.id < 1)) throw new Error("Invalid manual trigger identity.");
  const revision = input.trigger ? `comment-${input.trigger.id}` : input.headSha;
  const request = normalizeRequest(input.request);
  const selectedProfile = requestProfile(request);
  const id = createHash("sha256").update(`${input.repository}:${input.number}:${input.baseSha}:${revision}:${JSON.stringify(request)}:${filmVersion}`).digest("hex");
  return jobStore(env, "/enqueue", { ...input, request, profile: selectedProfile, id, retry });
}

export async function notifyJob(job, env) {
  if (job.status === "queued" && !job.error) {
    const brand = await cloudBrand(env, job.repository);
    const theme = job.request?.theme ?? brand?.theme ?? job.profile.theme;
    job = { ...job, brand, profile: brandProfile({ ...job.profile, theme }, brand) };
  }
  if (job.recap) return beginRender(env, job);
  let comment;
  try { comment = await publishJob(job, env); }
  catch (error) {
    if (job.status !== "queued" || !error.message.includes("The PR head changed")) throw error;
    return failJob(env, job.id, error, "Validating the queued revision");
  }
  const published = await jobStore(env, `/job/${job.id}/published`, {
    notificationId: job.notificationId, publication: job.error ? "failed" : job.status, commentUrl: comment.html_url,
  });
  if (published.ok && job.status === "queued" && !job.error) await beginRender(env, job);
  return published;
}

/** Moves an announced job to running with its brand and starts its own container with a fresh render secret. */
async function beginRender(env, job) {
  const renderSecret = randomBytes(32).toString("hex");
  const started = await jobStore(env, `/job/${job.id}/start`, { renderSecretHash: digest(renderSecret), brand: job.brand, profile: job.profile });
  if (!started.ok) return;
  console.log(`Cleantake renderer ${job.id.slice(0, 8)}:`, await startRenderer(env, job, renderSecret));
}

/** Records a failure and publishes it on the PR, unless the job already succeeded. */
export async function failJob(env, id, error, failureStage) {
  const stored = await jobStore(env, `/job/${id}/failed`, { error: publicFailure(error), failureStage });
  if (!stored.ok) return stored;
  const failed = await stored.json();
  return failed.recap || failed.published || failed.status === "ready" ? Response.json(failed) : notifyJob(failed, env);
}

/** Returns the ready job a watch token unlocks, or the Response that refuses it. */
async function watchable(request, env, id) {
  const response = await jobStore(env, `/job/${id}`);
  if (!response.ok) return new Response("Video not found", { status: 404 });
  const job = await response.json();
  const token = new URL(request.url).searchParams.get("token");
  if (!token || !job.watchToken || !equal(token, job.watchToken)) return new Response("Video not found", { status: 404 });
  if (!job.result || job.status !== "ready") return new Response("Video not ready", { status: 404 });
  if (job.result.expiresAt <= Date.now()) return new Response("This viewing link expired. Post a new @cleantake comment to generate a new link.", { status: 410 });
  return job;
}

async function page(request, env, id) {
  const job = await watchable(request, env, id);
  if (job instanceof Response) return job;
  const token = encodeURIComponent(new URL(request.url).searchParams.get("token"));
  const videoUrl = `/watch/${id}/video?token=${token}`, thumbnailUrl = `/watch/${id}/thumbnail?token=${token}`;
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaped(job.title)} · Cleantake</title><style>body{margin:0;background:#fff;color:#1f2328;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}main{max-width:1120px;margin:auto;padding:40px 24px}h1{font-size:32px;line-height:1.15;letter-spacing:-.8px;margin:12px 0 16px}p{color:#59636e}video{width:100%;aspect-ratio:16/9;background:#f6f8fa;border-radius:8px}a{color:#0969da}.meta{font-size:13px}</style></head><body><main><p>cleantake · PR video draft</p><h1>${escaped(job.title)}</h1><p class="meta">${escaped(job.repository)} #${job.number} · Source ${job.headSha.slice(0, 12)} · ${escaped(job.profile?.narrator ?? "Voiceover")} narration</p><video controls playsinline preload="metadata" poster="${escaped(thumbnailUrl)}" src="${escaped(videoUrl)}"></video><p><a href="${escaped(videoUrl)}" download>Download MP4</a> · <a href="${escaped(thumbnailUrl)}" download>Download thumbnail</a></p><p class="meta">This viewing link expires ${new Date(job.result.expiresAt).toISOString().slice(0, 10)}. Anyone holding it can view until expiry.</p></main></body></html>`;
  return new Response(body, { headers: {
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; media-src 'self'; frame-ancestors 'none'; base-uri 'none'`,
  } });
}

/**
 * Forwards a running job's planning request to ai-api-sub-bridge on the Mac mini. The BRIDGE Workers VPC
 * binding reaches it through a private Cloudflare Tunnel, and the bridge token stays in the Worker.
 */
async function planningBridge(request, env) {
  if (!env.BRIDGE || !env.BRIDGE_TOKEN) return Response.json({ error: { code: "bridge_not_configured" } }, { status: 503 });
  try {
    return await env.BRIDGE.fetch("http://127.0.0.1:8788/ask", {
      method: "POST", redirect: "manual", body: request.body,
      headers: { Authorization: `Bearer ${env.BRIDGE_TOKEN}`, "Content-Type": "application/json" },
    });
  } catch { return Response.json({ error: { code: "bridge_offline" } }, { status: 502 }); }
}

export async function videoAPI(request, env, ctx) {
  const url = new URL(request.url);
  if (!env.VIDEO_JOBS) return new Response("Video jobs are not configured", { status: 503 });
  const watch = url.pathname.match(/^\/watch\/([a-f0-9]{64})$/);
  if (watch && request.method === "GET") return page(request, env, watch[1]);
  const media = url.pathname.match(/^\/watch\/([a-f0-9]{64})\/(video|thumbnail)$/);
  if (media && ["GET", "HEAD"].includes(request.method)) {
    const job = await watchable(request, env, media[1]);
    return job instanceof Response ? job : serveArtifact(request, env, job, media[2]);
  }
  const route = url.pathname.match(/^\/api\/jobs\/([a-f0-9]{64})\/(artifacts\/video|artifacts\/thumbnail|complete|failed|bridge\/ask)$/);
  if (!route) return new Response("Not found", { status: 404 });
  const [, id, operation] = route;
  const current = await jobStore(env, `/job/${id}`);
  if (!current.ok) return current;
  const job = await current.json();
  const secret = (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (job.status !== "running" || !job.renderSecretHash || !secret || !equal(digest(secret), job.renderSecretHash)) return new Response("Unauthorized", { status: 401 });
  try {
    if (operation.startsWith("artifacts/") && request.method === "PUT") return storeArtifact(request, env, job, operation.slice(10));
    if (request.method !== "POST") return new Response("Not found", { status: 404 });
    if (operation === "bridge/ask") return await planningBridge(request, env);
    const text = await request.text();
    if (text.length > 20000) return new Response("Request too large", { status: 413 });
    const input = JSON.parse(text);
    if (operation === "failed") return await failJob(env, id, input.error, input.failureStage);
    const result = input.result;
    if (!result || !Number.isFinite(result.duration) || !Number.isFinite(result.expiresAt) || result.duration <= 0 || result.width !== 1920 || result.height !== 1080 || result.expiresAt <= Date.now() || result.expiresAt > Date.now() + 605100000) throw new Error("Invalid video receipt.");
    if (result.planning !== undefined && (![planning.provider, fallbackPlanning.provider].includes(result.planning?.provider) || !/^[\w./:-]{1,80}$/.test(result.planning?.model ?? ""))) throw new Error("Invalid planning record.");
    await verifyArtifacts(env, job, result);
    if (job.recap) {
      const completed = await jobStore(env, `/job/${id}/complete`, { result });
      return completed.ok ? Response.json({ status: "ready" }) : completed;
    }
    const watchToken = job.watchToken ?? randomBytes(32).toString("hex");
    const watchUrl = `${url.origin}/watch/${id}?token=${watchToken}`;
    const stored = await jobStore(env, `/job/${id}/complete`, { result, watchToken, watchUrl });
    if (!stored.ok) return stored;
    try {
      const ready = await stored.json();
      const published = await notifyJob(ready, env);
      if (published.ok && ready.status === "ready" && !ready.published && !ready.error) {
        ctx.waitUntil(publishVideoArtifact(ready, env));
      }
      return published;
    } catch (error) {
      await jobStore(env, `/job/${id}/failed`, { error: publicFailure(error), failureStage: "Publishing the video" });
      return Response.json({ error: publicFailure(error), watchUrl }, { status: 502 });
    }
  } catch (error) { return Response.json({ error: publicFailure(error) }, { status: 400 }); }
}
