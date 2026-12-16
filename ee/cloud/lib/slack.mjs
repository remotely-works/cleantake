import { videoResponse } from "./storage.mjs";

const userAgent = "OpenAI File Downloader, XaiImageApiFetch/1.0";

async function slackApi(fetchImpl, method, body) {
  const form = body instanceof URLSearchParams;
  const response = await fetchImpl(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.SLACK_BOT_TOKEN}`,
      "User-Agent": userAgent,
      "Content-Type": form ? "application/x-www-form-urlencoded" : "application/json; charset=utf-8",
    },
    body: form ? body : JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(`Slack ${method} failed: ${result.error || response.status}`);
  return result;
}

async function uploadVideo(fetchImpl, job, filename) {
  const video = await videoResponse(job.output_storage_key);
  const length = video.headers.get("content-length");
  try {
    const { upload_url, file_id } = await slackApi(fetchImpl, "files.getUploadURLExternal", new URLSearchParams({
      filename, length,
    }));
    const response = await fetchImpl(upload_url, {
      method: "POST", headers: { "Content-Type": "application/octet-stream", "Content-Length": length, "User-Agent": userAgent },
      body: video.body, duplex: "half",
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`Slack file upload failed: ${response.status}`);
    await slackApi(fetchImpl, "files.completeUploadExternal", { files: [{ id: file_id, title: job.pr_title || filename }] });
    return file_id;
  } finally {
    if (!video.body.locked) await video.body.cancel();
  }
}

export async function notifyRender(sql, job, origin, fetchImpl = fetch) {
  const recap = job.renderer_job_id && job.audit_json?.recap;
  if (!job.pr_number && !recap) return { skipped: true };
  const [repo] = await sql`SELECT r.full_name, o.slug, COALESCE(NULLIF(r.slack_channel_override, ''), o.slack_channel_id) AS channel
    FROM repositories r JOIN orgs o ON o.id = r.org_id
    WHERE r.id = ${job.repository_id} AND r.org_id = ${job.org_id} AND r.connected AND r.slack_notifications_enabled`;
  if (!repo) return { skipped: true };
  if (!process.env.SLACK_BOT_TOKEN) return { skipped: true, reason: "SLACK_BOT_TOKEN not set" };
  const channel = repo.channel || process.env.SLACK_DEFAULT_CHANNEL_ID;
  if (!channel) return { skipped: true, reason: "No Slack channel configured" };

  const reviewUrl = `${origin}/${repo.slug}/reviews/${job.id}`;
  const label = recap ? `${repo.full_name} · ${job.pr_title}` : `${repo.full_name} #${job.pr_number}`;
  const meta = [job.pr_author, job.duration_seconds && `${Math.round(job.duration_seconds)}s`].filter(Boolean);
  const text = [job.pr_url ? `<${job.pr_url}|${label}>` : label, `<${reviewUrl}|Watch & review>`, ...meta].join(" · ");
  const message = { text, unfurl_links: false, unfurl_media: false };

  function withCurrentJob(action) {
    return sql.begin(async tx => {
      const [current] = await tx`SELECT * FROM render_jobs WHERE id = ${job.id}
        AND status = 'completed' AND output_sha256 = ${job.output_sha256} FOR UPDATE`;
      return current && action(tx, current);
    });
  }

  const post = await withCurrentJob(async (tx, current) => {
    if (current.slack_message_ts) return { ts: current.slack_message_ts, channel: current.slack_channel_id, updated: true };
    const { ts, channel: postedChannel } = await slackApi(fetchImpl, "chat.postMessage", { channel, ...message });
    await tx`UPDATE render_jobs SET slack_message_ts = ${ts}, slack_channel_id = ${postedChannel}, updated_at = NOW()
      WHERE id = ${job.id}`;
    return { ts, channel: postedChannel, updated: false };
  });
  if (!post) return { skipped: true };

  const fileId = await withCurrentJob(async (tx, current) => {
    if (current.slack_video_sha256 === job.output_sha256) return current.slack_pending_file_id;
    const suffix = recap ? `${recap.frequency}-${new Date(recap.end).toISOString().slice(0, 10)}` : `pr-${job.pr_number}`;
    const filename = `${repo.full_name.split("/").pop()}-${suffix}.mp4`;
    const id = await uploadVideo(fetchImpl, current, filename);
    await tx`UPDATE render_jobs SET slack_pending_file_id = ${id}, slack_video_sha256 = ${job.output_sha256}
      WHERE id = ${job.id}`;
    return id;
  });
  if (fileId) await withCurrentJob(async (tx, current) => {
    if (current.slack_pending_file_id !== fileId) return;
    const result = await slackApi(fetchImpl, "chat.update", {
      channel: current.slack_channel_id, ts: current.slack_message_ts, ...message, blocks: [], file_ids: [fileId],
    });
    if (!result.message?.files?.some(file => file.id === fileId)) throw new Error("Slack did not attach the PR video");
    await tx`UPDATE render_jobs SET slack_pending_file_id = NULL, updated_at = NOW() WHERE id = ${job.id}`;
  });
  return { skipped: false, ...post };
}
