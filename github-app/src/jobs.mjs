import { artifactKey } from "./artifacts.mjs";

export class VideoJobs {
  constructor(ctx, env) {
    this.env = env;
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, status TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS cloud_pending (id TEXT PRIMARY KEY, revision INTEGER NOT NULL)");
  }

  get(id) {
    const row = this.sql.exec("SELECT body FROM jobs WHERE id = ?", id).toArray()[0];
    return row ? JSON.parse(row.body) : null;
  }

  save(job) {
    job.updatedAt = Date.now();
    this.sql.exec("INSERT INTO jobs (id,status,created,updated,body) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,updated=excluded.updated,body=excluded.body", job.id, job.status, job.createdAt, job.updatedAt, JSON.stringify(job));
    return job;
  }

  async transition(job) {
    if (!job.cloudStorage) return this.save(job);
    await this.ctx.storage.setAlarm(Date.now());
    const revision = (this.get(job.id)?.cloudRevision ?? 0) + 1;
    this.sql.exec("INSERT OR REPLACE INTO cloud_pending (id,revision) VALUES (?,?)", job.id, revision);
    return this.save({ ...job, cloudRevision: revision });
  }

  async alarm() {
    const pending = this.sql.exec("SELECT id,revision FROM cloud_pending").toArray();
    if (!pending.length) return;
    await this.ctx.storage.setAlarm(Date.now() + 30000);
    for (const { id, revision } of pending) {
      const job = this.get(id);
      const { result } = job;
      const event = {
        id, revision: job.cloudRevision, status: job.status, repository: job.repository, number: job.number,
        headSha: job.headSha, recap: job.recap, title: job.title, author: job.author, createdAt: job.createdAt, error: job.error,
        media: job.status === "ready" ? {
          video: artifactKey(job, "video", result.videoSha256), thumbnail: artifactKey(job, "thumbnail", result.thumbnailSha256),
          duration: result.duration, width: result.width, height: result.height,
        } : null,
      };
      try {
        const response = await fetch(this.env.CLOUD_JOB_URL, {
          method: "POST", redirect: "manual", signal: AbortSignal.timeout(20000),
          headers: { Authorization: `Bearer ${this.env.CLOUD_SYNC_SECRET}`, "Content-Type": "application/json", "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" },
          body: JSON.stringify(event),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        this.sql.exec("DELETE FROM cloud_pending WHERE id=? AND revision=?", id, revision);
      } catch (error) {
        console.error(`Cloud sync for ${id} will retry:`, error.message);
      }
    }
  }

  async fetch(request) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const path = new URL(request.url).pathname;
      const input = request.method === "POST" ? await request.json() : {};
      if (path === "/enqueue") {
        const previous = this.get(input.id);
        if (previous?.status === "queued" && !previous.commentUrl) return Response.json(previous, { headers: { "x-cleantake-created": "1" } });
        if (previous && (!input.retry || ["queued", "running"].includes(previous.status) || (previous.status === "ready" && previous.published && previous.result?.expiresAt > Date.now()))) return Response.json(previous);
        if ((previous?.failedAttempts ?? 0) >= 5) return Response.json({ error: "Five production attempts reached. Inspect the failure before starting another revision." }, { status: 409 });
        return Response.json(await this.transition({
          ...input, cloudStorage: Boolean(this.env.CLOUD_JOB_URL && this.env.CLOUD_VIDEOS), retry: undefined, status: input.error ? "failed" : "queued", progress: input.error ? "Manual request rejected" : "Waiting for the renderer", error: input.error ?? null,
          notificationId: crypto.randomUUID(), renderSecretHash: null,
          attempts: (previous?.attempts ?? 0) + 1, failedAttempts: previous?.failedAttempts ?? 0, createdAt: previous?.createdAt ?? Date.now(), published: false,
        }), { headers: { "x-cleantake-created": "1" } });
      }
      const match = path.match(/^\/job\/([a-f0-9]{64})(?:\/(start|complete|failed|published))?$/);
      if (!match) return Response.json({ error: "Not found" }, { status: 404 });
      const job = this.get(match[1]);
      if (!job) return Response.json({ error: "Job not found" }, { status: 404 });
      if (!match[2] && request.method === "GET") return Response.json(job);
      if (match[2] === "published") {
        if (input.notificationId !== job.notificationId) return Response.json({ error: "Invalid notification identity" }, { status: 409 });
        const state = job.error ? "failed" : job.status;
        const current = input.publication === undefined || input.publication === state;
        const success = current && state === "ready";
        return Response.json(this.save({ ...job, commentUrl: input.commentUrl,
          published: success || job.published, failurePublished: current ? state === "failed" : job.failurePublished,
          failedAttempts: success ? 0 : job.failedAttempts,
          progress: success ? "Video posted to the PR" : current && state === "failed" ? "Failure posted to the PR" : job.progress,
        }));
      }
      if (match[2] === "start") {
        if (job.status !== "queued") return Response.json({ error: "Only a queued job can start" }, { status: 409 });
        return Response.json(await this.transition({ ...job, status: "running", progress: "Rendering in the hosted container", renderSecretHash: input.renderSecretHash, startedAt: Date.now(),
          brand: input.brand ?? null, profile: input.profile ?? job.profile }));
      }
      if (match[2] === "failed") {
        if (job.published || job.status === "ready") return Response.json(job);
        return Response.json(await this.transition({ ...job, status: "failed", renderSecretHash: null, failedAttempts: (job.failedAttempts ?? 0) + 1, failureStage: String(input.failureStage ?? job.progress).slice(0, 240), error: String(input.error ?? "The renderer failed.").slice(0, 1800) }));
      }
      return Response.json(await this.transition({ ...job, status: "ready", progress: "Video and thumbnail ready", error: null, renderSecretHash: null, result: input.result, watchToken: job.watchToken ?? input.watchToken, watchUrl: job.watchUrl ?? input.watchUrl }));
    });
  }
}

export function jobStore(env, path, input) {
  const object = env.VIDEO_JOBS.get(env.VIDEO_JOBS.idFromName("jan"));
  return object.fetch(new Request(`https://jobs.internal${path}`, input === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }));
}
