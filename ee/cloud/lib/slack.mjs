import { playerKey } from "./slack-player.mjs";

export async function postPrVideoToSlack(sql, { org, repo, job, reviewUrl, thumbnailUrl = null }, fetchImpl = fetch) {
  const token = process.env.SLACK_BOT_TOKEN;
  const channel = repo?.slack_channel_override || org?.slack_channel_id || process.env.SLACK_DEFAULT_CHANNEL_ID;
  if (!token || !channel) {
    return { skipped: true, reason: !token ? "SLACK_BOT_TOKEN not set" : "No Slack channel configured" };
  }
  if (repo && !repo.slack_notifications_enabled) {
    return { skipped: true, reason: "slack_notifications_enabled is off for this repository" };
  }

  const origin = new URL(reviewUrl).origin;
  const label = `${repo?.full_name || org.slug} #${job.pr_number}`;
  const meta = [job.pr_author, job.duration_seconds && `${Math.round(job.duration_seconds)}s`].filter(Boolean).join(" · ");
  const blocks = [
    { type: "section", text: { type: "mrkdwn", text: `${job.pr_url ? `<${job.pr_url}|${label}>` : label} · <${reviewUrl}|Watch & review>${meta ? `\n${meta}` : ""}` } },
    { type: "video", title: { type: "plain_text", text: (job.pr_title || label).slice(0, 199) },
      title_url: reviewUrl, video_url: `${origin}/v1/renders/${job.id}/slack/${playerKey(job)}?autoplay=1`,
      thumbnail_url: thumbnailUrl || `${origin}/icon.png`, alt_text: `Video update for ${label}`, provider_name: "cleantake" },
  ];

  const isUpdate = Boolean(job.slack_message_ts && job.slack_channel_id);
  const endpoint = isUpdate ? "https://slack.com/api/chat.update" : "https://slack.com/api/chat.postMessage";
  const payload = {
    channel: isUpdate ? job.slack_channel_id : channel,
    ...(isUpdate ? { ts: job.slack_message_ts } : {}),
    text: `PR video ready: ${repo?.full_name || org.slug}${job.pr_number ? ` #${job.pr_number}` : ""} — ${reviewUrl}`,
    blocks,
    unfurl_links: false,
    unfurl_media: false,
  };

  const resp = await fetchImpl(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8", "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" },
    body: JSON.stringify(payload),
  });
  const data = await resp.json();
  if (!resp.ok || !data.ok) {
    throw new Error(`Slack ${isUpdate ? "chat.update" : "chat.postMessage"} failed: ${data.error || resp.status}`);
  }
  await sql`
    UPDATE render_jobs
    SET slack_message_ts = ${data.ts}, slack_channel_id = ${data.channel}, updated_at = NOW()
    WHERE id = ${job.id}
  `;
  return { skipped: false, ts: data.ts, channel: data.channel, updated: isUpdate };
}
