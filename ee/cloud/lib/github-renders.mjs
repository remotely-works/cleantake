import { newId } from "./auth.mjs";
import { recordRenderUsage } from "./renders.mjs";
import { notifyRender } from "./slack.mjs";

export async function syncGithubRender(sql, event, { origin, fetchImpl }) {
  const { id, revision, repository, number, title, author, headSha, createdAt, media } = event;
  const status = event.status === "ready" ? "completed" : event.status;
  if (!/^[a-f0-9]{64}$/.test(id) || !/^[a-f0-9]{40}$/.test(headSha) || !/^[\w.-]+\/[\w.-]+$/.test(repository)
    || !Number.isSafeInteger(number) || number < 1 || !Number.isSafeInteger(revision) || revision < 1
    || !Number.isSafeInteger(createdAt) || !Number.isFinite(new Date(createdAt).getTime())
    || typeof title !== "string" || !["queued", "running", "ready", "failed"].includes(event.status)) {
    throw Object.assign(new Error("Invalid renderer event"), { status: 400 });
  }
  const hash = (key, ext) => new RegExp(`^pr-videos/${id}/([a-f0-9]{64})\\.${ext}$`).exec(key)?.[1];
  const videoHash = hash(media?.video, "mp4"), thumbHash = hash(media?.thumbnail, "jpg");
  if (status === "completed" && (!videoHash || !thumbHash || !Number.isFinite(media.duration) || media.duration <= 0
    || !(Number.isSafeInteger(media.width) && media.width > 0) || !(Number.isSafeInteger(media.height) && media.height > 0))) {
    throw Object.assign(new Error("Invalid renderer media receipt"), { status: 400 });
  }

  const repos = await sql`
    SELECT r.id, r.org_id FROM repositories r JOIN orgs o ON o.id = r.org_id
    WHERE lower(o.github_org) = lower(${repository.split("/")[0]}) AND lower(r.full_name) = lower(${repository})
    AND ((r.connected AND r.pr_videos_enabled) OR EXISTS
      (SELECT 1 FROM render_jobs j WHERE j.renderer_job_id = ${id} AND j.org_id = r.org_id AND j.repository_id = r.id))`;
  if (!repos.length) return { ignored: true };
  if (repos.length !== 1) throw Object.assign(new Error("Ambiguous repository owner"), { status: 409 });
  const repo = repos[0];
  const ready = status === "completed";
  await sql.begin(async tx => {
    const [updated] = await tx`
      INSERT INTO render_jobs (id, renderer_job_id, org_id, repository_id, batch_id, source_sha256, quality, status, pr_number,
        pr_title, pr_url, pr_author, head_sha, created_at, audit_json, error, output_storage_key, output_sha256,
        thumbnail_storage_key, thumbnail_sha256, duration_seconds, width, height)
      VALUES (${newId("job")}, ${id}, ${repo.org_id}, ${repo.id}, ${id}, ${headSha}, 'looks', ${status}, ${number},
        ${title}, ${`https://github.com/${repository}/pull/${number}`}, ${author ?? null}, ${headSha}, ${new Date(createdAt)},
        ${tx.json({ source: "github-app", revision })}, ${event.error ?? null}, ${ready ? media.video : null}, ${videoHash ?? null},
        ${ready ? media.thumbnail : null}, ${thumbHash ?? null}, ${ready ? media.duration : null},
        ${ready ? media.width : null}, ${ready ? media.height : null})
      ON CONFLICT (renderer_job_id) DO UPDATE SET status = excluded.status, audit_json = excluded.audit_json, error = excluded.error,
        output_storage_key = excluded.output_storage_key, output_sha256 = excluded.output_sha256,
        thumbnail_storage_key = excluded.thumbnail_storage_key, thumbnail_sha256 = excluded.thumbnail_sha256,
        duration_seconds = excluded.duration_seconds, width = excluded.width, height = excluded.height, updated_at = now()
      WHERE render_jobs.org_id = excluded.org_id AND render_jobs.repository_id = excluded.repository_id
        AND render_jobs.head_sha = excluded.head_sha AND render_jobs.pr_number = excluded.pr_number
        AND (render_jobs.audit_json->>'revision')::bigint < ${revision}
      RETURNING *`;
    if (updated && ready) await recordRenderUsage(tx, updated);
  });
  if (ready) {
    const [job] = await sql`SELECT * FROM render_jobs WHERE renderer_job_id = ${id} AND org_id = ${repo.org_id}
      AND status = 'completed' AND audit_json->>'revision' = ${String(revision)}
      AND (slack_video_sha256 IS DISTINCT FROM output_sha256 OR slack_pending_file_id IS NOT NULL)`;
    if (job) await notifyRender(sql, job, origin, fetchImpl);
  }
  return { synced: true };
}
