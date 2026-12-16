import { createHash, timingSafeEqual } from "node:crypto";
import { newId } from "./auth.mjs";
import { checkSpendCap } from "./billing.mjs";
import { createInstallationToken } from "./github-app.mjs";
import { resolveOrgConfig } from "./brand.mjs";
import { jsonResponse } from "./http.mjs";
import { recordRenderUsage } from "./renders.mjs";
import { notifyRender } from "./slack.mjs";
import { VOICE_IDS } from "./voices.mjs";

/**
 * Check that a request carries the secret shared with the hosted renderer.
 * Returns the response that refuses it, or null when the renderer may proceed.
 */
export function refuseRenderer(request) {
  const secret = process.env.CLOUD_SYNC_SECRET;
  if (!secret) return jsonResponse({ error: "Renderer sync is not configured" }, 503);
  const digest = (value) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(request.headers.get("authorization") || ""), digest(`Bearer ${secret}`))) {
    return jsonResponse({ error: "Unauthorized renderer" }, 401);
  }
  return null;
}

/**
 * Resolve the brand a PR video of a repository uses: the organization brand with the repository's overrides,
 * plus the ElevenLabs id of its narrator. `brand` is null unless one organization accepts PR videos for the repository.
 */
export async function rendererBrand(sql, repository) {
  if (typeof repository !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
    throw Object.assign(new Error("Invalid repository"), { status: 400 });
  }
  const repos = await sql`
    SELECT r.org_id, r.full_name FROM repositories r JOIN orgs o ON o.id = r.org_id
    WHERE lower(o.github_org) = lower(${repository.split("/")[0]}) AND lower(r.full_name) = lower(${repository})
    AND r.connected AND r.pr_videos_enabled`;
  if (!repos.length) return { repo: null, brand: null };
  if (repos.length !== 1) throw Object.assign(new Error("Ambiguous repository owner"), { status: 409 });
  const config = await resolveOrgConfig(sql, repos[0].org_id, repos[0].full_name);
  return {
    repo: config.repo,
    brand: { name: config.brand.name, theme: config.defaults.theme, tokens: config.brand.tokens },
    voice: { ...config.voice, id: VOICE_IDS[String(config.voice.default ?? "").toLowerCase()] ?? null },
    cta: config.cta,
  };
}

export async function rendererSchedules(sql, repositories, due = null) {
  if (due !== null ? !/^([01]\d|2[0-3]):[0-5]\d$/.test(due) || repositories.length
    : !repositories.length || repositories.some(name => typeof name !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(name))) {
    throw Object.assign(new Error("Invalid repository or schedule"), { status: 400 });
  }
  const rows = await sql`
    SELECT lower(r.full_name) AS repository, r.org_id, o.github_installation_id,
      r.connected AND r.connection_mode = 'github_app' AND o.github_installation_id IS NOT NULL AS app_connected,
      r.connected AND r.connection_mode = 'github_app' AND r.pr_videos_enabled
        AND o.github_installation_id IS NOT NULL AND o.subscription_status IN ('active', 'trialing') AS enabled,
      r.video_frequency AS frequency, r.video_time_utc AS time
    FROM repositories r JOIN orgs o ON o.id = r.org_id
    WHERE lower(o.github_org) = lower(split_part(r.full_name, '/', 1))
      AND ${due === null ? sql`lower(r.full_name) = ANY(${repositories.map(name => name.toLowerCase())})`
        : sql`r.video_time_utc = ${due} AND r.video_frequency IN ('daily', 'weekly')`}`;
  if (new Set(rows.map(row => row.repository)).size !== rows.length) {
    throw Object.assign(new Error("Ambiguous repository owner"), { status: 409 });
  }
  return rows.map(({ github_installation_id, ...row }) => ({ ...row, installationId: Number(github_installation_id) }));
}

export async function rendererAccess(sql, repository, installationId) {
  const [row] = await rendererSchedules(sql, [repository]);
  if (!row?.enabled || row.installationId !== installationId) return null;
  await checkSpendCap(sql, row.org_id);
  return row;
}

/** Issue a short-lived grant for one enabled repository, never a full installation token. */
export async function rendererToken(sql, { repository, installationId, repositoryId, access }) {
  if (!["read", "write"].includes(access) || (!Number.isSafeInteger(repositoryId) && !(access === "read" && repositoryId === undefined))) {
    throw Object.assign(new Error("Invalid renderer token request"), { status: 400 });
  }
  const row = await rendererAccess(sql, repository, installationId);
  if (!row) throw Object.assign(new Error("Repository is not enabled"), { status: 403 });
  const token = await createInstallationToken(row.installationId, {
    repository: row.repository, repositoryId, permissions: { pull_requests: access },
  });
  return { token };
}

function validRecap({ frequency, start, end, pulls }) {
  const days = frequency === "daily" ? 1 : frequency === "weekly" ? 7 : 0;
  return days && Number.isSafeInteger(start) && Number.isSafeInteger(end) && end - start === days * 86400000
    && end % 60000 === 0 && (days === 1 || new Date(end).getUTCDay() === 1)
    && Array.isArray(pulls) && pulls.length && pulls.every(n => Number.isSafeInteger(n) && n > 0)
    && new Set(pulls).size === pulls.length;
}

export async function syncGithubRender(sql, event, { origin, fetchImpl }) {
  const { id, revision, repository, number, title, author, headSha, createdAt, media } = event;
  const status = event.status === "ready" ? "completed" : event.status;
  const recap = event.recap;
  const validSource = recap ? number === null && headSha === null && validRecap(recap)
    : Number.isSafeInteger(number) && number > 0 && /^[a-f0-9]{40}$/.test(headSha);
  if (!/^[a-f0-9]{64}$/.test(id) || !validSource || !/^[\w.-]+\/[\w.-]+$/.test(repository)
    || !Number.isSafeInteger(revision) || revision < 1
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
  const sourceHash = recap ? createHash("sha256").update(JSON.stringify(recap)).digest("hex") : headSha;
  const prUrl = recap ? null : `https://github.com/${repository}/pull/${number}`;
  await sql.begin(async tx => {
    const [updated] = await tx`
      INSERT INTO render_jobs (id, renderer_job_id, org_id, repository_id, batch_id, source_sha256, quality, status, pr_number,
        pr_title, pr_url, pr_author, head_sha, created_at, audit_json, error, output_storage_key, output_sha256,
        thumbnail_storage_key, thumbnail_sha256, duration_seconds, width, height)
      VALUES (${newId("job")}, ${id}, ${repo.org_id}, ${repo.id}, ${id}, ${sourceHash}, 'looks', ${status}, ${number},
        ${title}, ${prUrl}, ${author ?? null}, ${headSha}, ${new Date(createdAt)},
        ${tx.json({ source: "github-app", revision, recap })}, ${event.error ?? null}, ${ready ? media.video : null}, ${videoHash ?? null},
        ${ready ? media.thumbnail : null}, ${thumbHash ?? null}, ${ready ? media.duration : null},
        ${ready ? media.width : null}, ${ready ? media.height : null})
      ON CONFLICT (renderer_job_id) DO UPDATE SET status = excluded.status, audit_json = excluded.audit_json, error = excluded.error,
        output_storage_key = excluded.output_storage_key, output_sha256 = excluded.output_sha256,
        thumbnail_storage_key = excluded.thumbnail_storage_key, thumbnail_sha256 = excluded.thumbnail_sha256,
        duration_seconds = excluded.duration_seconds, width = excluded.width, height = excluded.height, updated_at = now()
      WHERE render_jobs.org_id = excluded.org_id AND render_jobs.repository_id = excluded.repository_id
        AND render_jobs.source_sha256 = excluded.source_sha256 AND render_jobs.pr_number IS NOT DISTINCT FROM excluded.pr_number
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
