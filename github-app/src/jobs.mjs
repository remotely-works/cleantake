export class VideoJobs {
  constructor(ctx) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, status TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL)");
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

  async fetch(request) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const path = new URL(request.url).pathname;
      const input = request.method === "POST" ? await request.json() : {};
      if (path === "/list") return Response.json(this.sql.exec("SELECT body FROM jobs ORDER BY created DESC LIMIT 50").toArray().map(row => JSON.parse(row.body)));
      if (path === "/enqueue") {
        const previous = this.get(input.id);
        if (previous && (!input.retry || ["queued", "running"].includes(previous.status) || (previous.status === "ready" && previous.published && previous.result?.expiresAt > Date.now()))) return Response.json(previous);
        if ((previous?.failedAttempts ?? 0) >= 5) return Response.json({ error: "Five production attempts reached. Inspect the failure before starting another revision." }, { status: 409 });
        return Response.json(this.save({
          ...input, retry: undefined, status: input.error ? "failed" : "queued", progress: input.error ? "Manual request rejected" : "Waiting for the renderer", error: input.error ?? null,
          notificationId: crypto.randomUUID(), announcementUntil: Date.now() + 30000,
          attempts: (previous?.attempts ?? 0) + 1, failedAttempts: previous?.failedAttempts ?? 0, createdAt: previous?.createdAt ?? Date.now(), published: false,
        }), { headers: { "x-cleantake-created": "1" } });
      }
      if (path === "/unannounced") {
        const row = this.sql.exec("SELECT body FROM jobs WHERE COALESCE(json_extract(body,'$.announcementUntil'),0) < ? AND ((status = 'queued' AND json_extract(body,'$.commentUrl') IS NULL) OR (status = 'failed' AND COALESCE(json_extract(body,'$.failurePublished'),0) = 0) OR (status = 'ready' AND COALESCE(json_extract(body,'$.published'),0) = 0)) ORDER BY updated LIMIT 1", Date.now()).toArray()[0];
        if (!row) return Response.json(null);
        const job = JSON.parse(row.body);
        return Response.json(this.save({ ...job, notificationId: job.notificationId ?? crypto.randomUUID(), announcementUntil: Date.now() + 30000 }));
      }
      if (path === "/lease") {
        for (const row of this.sql.exec("SELECT body FROM jobs WHERE status = 'running'").toArray()) {
          const job = JSON.parse(row.body);
          if (job.leaseUntil < Date.now()) this.save({ ...job, status: "failed", error: "The renderer's lease expired. Inspect the renderer and retry explicitly." });
        }
        const row = this.sql.exec("SELECT body FROM jobs WHERE status = 'queued' AND json_extract(body,'$.commentUrl') IS NOT NULL ORDER BY created LIMIT 1").toArray()[0];
        if (!row) return Response.json(null);
        const job = JSON.parse(row.body);
        return Response.json(this.save({ ...job, status: "running", leaseId: crypto.randomUUID(), leaseUntil: Date.now() + 2700000, progress: "Starting the renderer" }));
      }
      const match = path.match(/^\/job\/([a-f0-9]{64})(?:\/(progress|complete|failed|published))?$/);
      if (!match) return Response.json({ error: "Not found" }, { status: 404 });
      const job = this.get(match[1]);
      if (!job) return Response.json({ error: "Job not found" }, { status: 404 });
      if (!match[2] && request.method === "GET") return Response.json(job);
      if (match[2] === "published") {
        const authorized = job.notificationId ? input.notificationId === job.notificationId : input.leaseId === job.leaseId && !!job.leaseId;
        if (!authorized) return Response.json({ error: "Invalid notification identity" }, { status: 409 });
        const state = job.error ? "failed" : job.status;
        const current = input.publication === undefined || input.publication === state;
        const success = current && state === "ready";
        return Response.json(this.save({ ...job, commentUrl: input.commentUrl,
          published: success || job.published, failurePublished: current ? state === "failed" : job.failurePublished,
          announcementUntil: current ? 0 : job.announcementUntil,
          failedAttempts: success ? 0 : job.failedAttempts,
          progress: success ? "Video posted to the PR" : current && state === "failed" ? "Failure posted to the PR" : job.progress,
        }));
      }
      const queuedFailure = match[2] === "failed" && job.status === "queued" && !!job.notificationId && input.notificationId === job.notificationId;
      if (!queuedFailure && (input.leaseId !== job.leaseId || !job.leaseId)) return Response.json({ error: "Invalid production lease" }, { status: 409 });
      if (match[2] === "progress") return Response.json(this.save({ ...job, progress: String(input.progress).slice(0, 240), leaseUntil: Date.now() + 2700000 }));
      if (match[2] === "failed") {
        if (job.published) return Response.json(job);
        return Response.json(this.save({ ...job, status: job.status === "ready" ? "ready" : "failed", failedAttempts: (job.failedAttempts ?? 0) + (job.failedLeaseId === job.leaseId ? 0 : 1), failedLeaseId: job.leaseId, announcementUntil: Date.now() + 30000, failureStage: input.failureStage ?? job.progress, error: String(input.error).slice(0, 1800) }));
      }
      if (match[2] === "complete") return Response.json(this.save({ ...job, status: "ready", progress: "Video and thumbnail ready", error: null, announcementUntil: Date.now() + 30000, result: input.result, watchToken: job.watchToken ?? input.watchToken, watchUrl: job.watchUrl ?? input.watchUrl }));
      return Response.json({ error: "Not found" }, { status: 404 });
    });
  }
}

export function jobStore(env, path, input) {
  const object = env.VIDEO_JOBS.get(env.VIDEO_JOBS.idFromName("jan"));
  return object.fetch(new Request(`https://jobs.internal${path}`, input === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }));
}
