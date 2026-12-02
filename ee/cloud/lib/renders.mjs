import { newId } from "./auth.mjs";
import { checkSpendCap, recordUsage } from "./billing.mjs";
import { postPrVideoToSlack } from "./slack.mjs";
import { getObject, putObject, sha256Hex } from "./storage.mjs";

export async function createRenderJob(sql, ctx, payload, { origin }) {
  await checkSpendCap(sql, ctx.org_id);
  const jobId = newId("job");
  const {
    batch_id = newId("batch"),
    source_sha256 = "unknown",
    candidate = "a",
    quality = "draft",
    scale = 1,
    resolution = null,
    files = {},
    repository_id = null,
    pr_number = null,
    pr_title = null,
    pr_url = null,
    pr_author = null,
    head_sha = null,
  } = payload;

  // Store sealed source bundle in object storage for stateless worker retrieval
  if (files && Object.keys(files).length > 0) {
    const bundleKey = `orgs/${ctx.org_id}/jobs/${jobId}/bundle.json`;
    await putObject(bundleKey, Buffer.from(JSON.stringify({ batch_id, source_sha256, candidate, files })), "application/json");
  }

  const [job] = await sql`
    INSERT INTO render_jobs (
      id, org_id, repository_id, batch_id, source_sha256, candidate, quality, scale, resolution,
      status, pr_number, pr_title, pr_url, pr_author, head_sha, created_by
    ) VALUES (
      ${jobId}, ${ctx.org_id}, ${repository_id}, ${batch_id}, ${source_sha256}, ${candidate},
      ${quality}, ${Number(scale) || 1}, ${resolution}, 'queued',
      ${pr_number}, ${pr_title}, ${pr_url}, ${pr_author}, ${head_sha}, ${ctx.user_id || null}
    )
    RETURNING *
  `;

  if (process.env.WORKER_URL && files && Object.keys(files).length > 0) {
    fetch(`${process.env.WORKER_URL.replace(/\/+$/, "")}/render`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.WORKER_SECRET ? { Authorization: `Bearer ${process.env.WORKER_SECRET}` } : {}),
      },
      body: JSON.stringify({
        job_id: jobId,
        org_id: ctx.org_id,
        scale: Number(scale) || 1,
        bundle: { batch_id, source_sha256, candidate, files },
        callback_url: `${origin}/v1/renders/${jobId}/complete`,
      }),
    }).catch(() => {});
  }

  return {
    id: job.id,
    status: job.status,
    status_url: `${origin}/v1/renders/${job.id}`,
    review_url: `${origin}/${ctx.org_slug}/reviews/${job.id}`,
    poll_interval: 2,
  };
}

export async function completeRenderJob(sql, jobId, {
  videoBuffer,
  thumbnailBuffer = null,
  durationSeconds = 30,
  width = 1920,
  height = 1080,
  audit = { ok: true },
  origin = "http://127.0.0.1:5300",
}, fetchImpl = fetch) {
  const [job] = await sql`SELECT * FROM render_jobs WHERE id = ${jobId} LIMIT 1`;
  if (!job) throw Object.assign(new Error("Render job not found."), { status: 404 });

  const videoKey = `orgs/${job.org_id}/renders/${job.id}/video.mp4`;
  const videoPut = await putObject(videoKey, videoBuffer, "video/mp4");

  let thumbKey = null;
  let thumbSha = null;
  if (thumbnailBuffer) {
    thumbKey = `orgs/${job.org_id}/renders/${job.id}/thumbnail.jpg`;
    const thumbPut = await putObject(thumbKey, thumbnailBuffer, "image/jpeg");
    thumbSha = thumbPut.sha256;
  }

  const [updated] = await sql`
    UPDATE render_jobs
    SET status = 'completed',
        output_storage_key = ${videoKey},
        output_sha256 = ${videoPut.sha256},
        thumbnail_storage_key = ${thumbKey},
        thumbnail_sha256 = ${thumbSha},
        duration_seconds = ${durationSeconds},
        width = ${width},
        height = ${height},
        audit_json = ${sql.json(audit)},
        updated_at = NOW()
    WHERE id = ${jobId}
    RETURNING *
  `;

  const scaleFactor = Number(updated.scale) >= 2 ? 2 : 1;
  const costCents = Math.max(1, Math.ceil((Number(durationSeconds) / 30) * 5 * scaleFactor));
  await recordUsage(sql, {
    orgId: updated.org_id,
    userId: updated.created_by,
    repositoryId: updated.repository_id,
    renderJobId: updated.id,
    kind: "render",
    units: Number(durationSeconds) || 0,
    unitType: "seconds",
    estimatedCostCents: costCents,
    metadata: { scale: updated.scale, resolution: updated.resolution, width, height },
  });

  const [org] = await sql`SELECT * FROM orgs WHERE id = ${updated.org_id} LIMIT 1`;
  const [repo] = updated.repository_id
    ? await sql`SELECT * FROM repositories WHERE id = ${updated.repository_id} LIMIT 1`
    : [];

  let slackResult = { skipped: true };
  if (updated.pr_number && org && repo?.slack_notifications_enabled) {
    const [sb] = await sql`SELECT id, latest_version_number FROM storyboards WHERE repository_id = ${repo.id} LIMIT 1`;
    const reviewUrl = `${origin}/${org.slug}/reviews/${updated.id}`;
    const storyboardUrl = sb ? `${origin}/${org.slug}/storyboards/${sb.id}` : null;
    const thumbnailUrl = thumbKey ? `${origin}/v1/renders/${updated.id}/thumbnail` : null;
    slackResult = await postPrVideoToSlack(sql, {
      org, repo, job: updated, reviewUrl, storyboardUrl, storyboardVersion: sb?.latest_version_number, thumbnailUrl,
    }, fetchImpl);
  }

  return { job: updated, slack: slackResult };
}

export async function getRenderJobStatus(sql, orgId, jobId, { origin = "http://127.0.0.1:5300", includeBase64 = false } = {}) {
  const [job] = await sql`
    SELECT j.*, o.slug AS org_slug
    FROM render_jobs j
    JOIN orgs o ON o.id = j.org_id
    WHERE j.org_id = ${orgId} AND j.id = ${jobId}
    LIMIT 1
  `;
  if (!job) throw Object.assign(new Error("Render job not found."), { status: 404 });

  const base = {
    id: job.id,
    status: job.status,
    error: job.error,
    sha256: job.output_sha256,
    duration_seconds: job.duration_seconds,
    width: job.width,
    height: job.height,
    audit: job.audit_json,
    review_url: `${origin}/${job.org_slug}/reviews/${job.id}`,
    download_url: job.output_storage_key ? `${origin}/v1/renders/${job.id}/video` : null,
    thumbnail_url: job.thumbnail_storage_key ? `${origin}/v1/renders/${job.id}/thumbnail` : null,
  };
  if (includeBase64 && job.status === "completed" && job.output_storage_key) {
    const bytes = await getObject(job.output_storage_key);
    base.video_base64 = bytes.toString("base64");
    base.sha256 = job.output_sha256 || sha256Hex(bytes);
  }
  return base;
}

/**
 * Multi-repo GitHub PR webhook dispatcher.
 * Checks `repositories.pr_videos_enabled` (and `storyboard_auto_update`) so connected repos
 * with PR videos turned off are cleanly ignored until activated by an org admin.
 */
export async function handleGithubPrWebhook(sql, payload, { origin }) {
  const action = payload.action;
  if (!["opened", "reopened", "synchronize"].includes(action)) {
    return { ignored: true, reason: `action ${action} ignored` };
  }
  const fullName = payload.repository?.full_name;
  const pr = payload.pull_request;
  if (!fullName || !pr) throw Object.assign(new Error("Missing repository or pull_request in webhook payload."), { status: 400 });

  const [repo] = await sql`
    SELECT r.*, o.slug AS org_slug
    FROM repositories r
    JOIN orgs o ON o.id = r.org_id
    WHERE r.full_name = ${fullName}
    LIMIT 1
  `;
  if (!repo || !repo.connected) return { ignored: true, reason: `repository ${fullName} is not connected` };
  if (!repo.pr_videos_enabled) return { ignored: true, reason: `pr_videos_enabled is off for ${fullName}` };

  // Deduplicate on (repository_id, pr_number, head_sha)
  const headSha = pr.head?.sha || "unknown";
  const [existing] = await sql`
    SELECT id, status FROM render_jobs
    WHERE repository_id = ${repo.id} AND pr_number = ${pr.number} AND head_sha = ${headSha}
    LIMIT 1
  `;
  if (existing) return { deduplicated: true, job_id: existing.id, status: existing.status };

  const created = await createRenderJob(
    sql,
    { org_id: repo.org_id, org_slug: repo.org_slug, user_id: null },
    {
      batch_id: `pr-${pr.number}-${headSha.slice(0, 8)}`,
      source_sha256: headSha,
      candidate: "a",
      quality: "looks",
      scale: 1,
      repository_id: repo.id,
      pr_number: pr.number,
      pr_title: pr.title,
      pr_url: pr.html_url,
      pr_author: pr.user?.login || null,
      head_sha: headSha,
    },
    { origin },
  );

  return {
    queued: true,
    job_id: created.id,
    repository: fullName,
    pr_number: pr.number,
    storyboard_auto_update: repo.storyboard_auto_update,
    review_url: created.review_url,
  };
}
