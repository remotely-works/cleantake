import { validEditorLink } from "../editor-link.mjs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { jobStore } from "./jobs.mjs";
import { serveArtifact, storeArtifact, verifyArtifacts } from "./artifacts.mjs";
import { wakeRenderer } from "./renderer.mjs";
import { github, installationToken, publishJob } from "./github.mjs";
import { publicFailure } from "../failure.mjs";
import { filmVersion, planning } from "../profile.mjs";
import { normalizeRequest, requestProfile } from "./video-request.mjs";

const escaped = value => String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
export const videoEnabled = (repository, env) => (env.VIDEO_REPOSITORIES ?? "").split(",").map(value => value.trim().toLowerCase()).includes(repository.toLowerCase());
const equal = (a, b) => { const x = Buffer.from(a ?? ""); const y = Buffer.from(b ?? ""); return x.length === y.length && timingSafeEqual(x, y); };

export async function enqueueVideo(input, env, retry = false) {
  if (!videoEnabled(input.repository, env)) throw new Error("This repository is not enabled for video production.");
  if (!Number.isSafeInteger(input.number) || input.number < 1 || !/^[a-f0-9]{40}$/.test(input.headSha) || !Number.isSafeInteger(input.repositoryId) || !Number.isSafeInteger(input.installationId)) throw new Error("Invalid PR video context.");
  if (input.trigger && (!Number.isSafeInteger(input.trigger.id) || input.trigger.id < 1)) throw new Error("Invalid manual trigger identity.");
  const revision = input.trigger ? `comment-${input.trigger.id}` : input.headSha;
  const request = normalizeRequest(input.request);
  const selectedProfile = requestProfile(request);
  const id = createHash("sha256").update(`${input.repository}:${input.number}:${input.baseSha}:${revision}:${JSON.stringify(request)}:${filmVersion}`).digest("hex");
  return jobStore(env, "/enqueue", { ...input, request, profile: selectedProfile, id, retry });
}

export async function notifyJob(job, env) {
  let comment;
  try { comment = await publishJob(job, env); }
  catch (error) {
    if (job.status !== "queued" || !error.message.includes("The PR head changed")) throw error;
    const failed = await jobStore(env, `/job/${job.id}/failed`, { notificationId: job.notificationId, error: publicFailure(error), failureStage: "Validating the queued revision" });
    if (!failed.ok) return failed;
    return notifyJob(await failed.json(), env);
  }
  const published = await jobStore(env, `/job/${job.id}/published`, {
    leaseId: job.leaseId, notificationId: job.notificationId,
    publication: job.error ? "failed" : job.status, commentUrl: comment.html_url,
  });
  if (published.ok && job.status === "queued" && !job.error) await wakeRenderer(env).catch(error => console.error("Cleantake renderer wake failed:", error.message));
  return published;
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
  const editor = job.result.editorUrl ? `<a href="${escaped(job.result.editorUrl)}">Open in clean_video</a> · ` : "";
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaped(job.title)} · Cleantake</title><style>body{margin:0;background:#fff;color:#1f2328;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}main{max-width:1120px;margin:auto;padding:40px 24px}h1{font-size:32px;line-height:1.15;letter-spacing:-.8px;margin:12px 0 16px}p{color:#59636e}video{width:100%;aspect-ratio:16/9;background:#f6f8fa;border-radius:8px}a{color:#0969da}.meta{font-size:13px}</style></head><body><main><p>cleantake · PR video draft</p><h1>${escaped(job.title)}</h1><p class="meta">${escaped(job.repository)} #${job.number} · Source ${job.headSha.slice(0, 12)} · ${escaped(job.profile?.narrator ?? "Voiceover")} narration</p><video controls playsinline preload="metadata" poster="${escaped(thumbnailUrl)}" src="${escaped(videoUrl)}"></video><p>${editor}<a href="${escaped(videoUrl)}" download>Download MP4</a> · <a href="${escaped(thumbnailUrl)}" download>Download thumbnail</a></p><p class="meta">This viewing link expires ${new Date(job.result.expiresAt).toISOString().slice(0, 10)}. Anyone holding it can view until expiry.</p></main></body></html>`;
  return new Response(body, { headers: {
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; media-src 'self'; frame-ancestors 'none'; base-uri 'none'`,
  } });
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
  if (!env.RUNNER_TOKEN) return new Response("Runner authentication is not configured", { status: 503 });
  if (!equal(request.headers.get("Authorization"), `Bearer ${env.RUNNER_TOKEN}`)) return new Response("Unauthorized", { status: 401 });
  try {
    if (url.pathname === "/api/jobs" && request.method === "GET") return jobStore(env, "/list");
    if (url.pathname === "/api/jobs/lease" && request.method === "POST") {
      const pending = await (await jobStore(env, "/unannounced")).json();
      if (pending) ctx.waitUntil(notifyJob(pending, env).catch(error => console.error("Cleantake notification retry failed:", publicFailure(error))));
      const hosted = (await request.clone().json().catch(() => ({})))?.hosted === true;
      const leased = await jobStore(env, "/lease", {});
      const job = hosted && leased.ok ? await leased.clone().json() : null;
      if (!job) return leased;
      try { return Response.json({ ...job, githubToken: await installationToken(job, env, AbortSignal.timeout(10000), { pull_requests: "read" }) }); }
      catch (error) {
        await jobStore(env, `/job/${job.id}/failed`, { leaseId: job.leaseId, error: publicFailure(error), failureStage: "Authorizing the hosted renderer" });
        throw error;
      }
    }
    const upload = url.pathname.match(/^\/api\/jobs\/([a-f0-9]{64})\/artifacts\/(video|thumbnail)$/);
    if (upload && request.method === "PUT") {
      const stored = await jobStore(env, `/job/${upload[1]}`);
      return stored.ok ? storeArtifact(request, env, await stored.json(), upload[2]) : stored;
    }
    const text = request.method === "POST" ? await request.text() : "{}";
    if (text.length > 20000) return new Response("Request too large", { status: 413 });
    const input = JSON.parse(text);
    if (url.pathname === "/api/jobs" && request.method === "POST") {
      if (typeof input.repository !== "string" || !videoEnabled(input.repository, env)) return new Response("Repository not enabled", { status: 403 });
      const token = await installationToken(input, env, AbortSignal.timeout(10000));
      const pr = await github(`/repos/${input.repository}/pulls/${input.number}`, token, AbortSignal.timeout(10000));
      if (!pr.base.repo.private || pr.head.repo?.full_name !== input.repository || pr.head.sha !== input.headSha || pr.base.repo.id !== input.repositoryId) throw new Error("The private PR context changed or is not eligible.");
      const queued = await enqueueVideo(input, env, true);
      if (!queued.ok) return queued;
      const created = queued.headers.get("x-cleantake-created") === "1";
      const job = await queued.json();
      if (created) await notifyJob(job, env);
      return Response.json(job);
    }
    const match = url.pathname.match(/^\/api\/jobs\/([a-f0-9]{64})\/(progress|complete|failed)$/);
    if (!match || request.method !== "POST") return new Response("Not found", { status: 404 });
    const id = match[1];
    const operation = match[2];
    if (operation === "progress") return jobStore(env, `/job/${id}/progress`, input);
    if (operation === "failed") {
      const stored = await jobStore(env, `/job/${id}/failed`, { ...input, error: publicFailure(input.error), failureStage: input.failureStage });
      if (!stored.ok) return stored;
      const failed = await stored.json();
      if (failed.published) return Response.json(failed);
      return await notifyJob(failed, env);
    }
    const previous = await jobStore(env, `/job/${id}`);
    if (!previous.ok) return previous;
    const job = await previous.json();
    const result = input.result;
    if (!result || !Number.isFinite(result.duration) || !Number.isFinite(result.expiresAt) || Math.abs(result.duration - (job.profile?.duration ?? 60)) > 0.15 || result.width !== 1920 || result.height !== 1080 || result.expiresAt <= Date.now() || result.expiresAt > Date.now() + 605100000) throw new Error("Invalid video receipt.");
    if ((result.editorUrl || result.editorProjectId) && !validEditorLink(result.editorUrl, result.editorProjectId)) throw new Error("Invalid local editor link.");
    if (result.planning !== undefined && (!planning.some(entry => entry.provider === result.planning?.provider) || !/^[\w./:-]{1,80}$/.test(result.planning?.model ?? ""))) throw new Error("Invalid planning record.");
    await verifyArtifacts(env, job, result);
    const watchToken = job.watchToken ?? randomBytes(32).toString("hex");
    const watchUrl = `${url.origin}/watch/${id}?token=${watchToken}`;
    const stored = await jobStore(env, `/job/${id}/complete`, { leaseId: input.leaseId, result, watchToken, watchUrl });
    if (!stored.ok) return stored;
    const ready = await stored.json();
    try {
      return await notifyJob(ready, env);
    } catch (error) {
      await jobStore(env, `/job/${id}/failed`, { leaseId: input.leaseId, error: publicFailure(error), failureStage: "Publishing the video" });
      return Response.json({ error: publicFailure(error), watchUrl }, { status: 502 });
    }
  } catch (error) { return Response.json({ error: publicFailure(error) }, { status: 400 }); }
}
