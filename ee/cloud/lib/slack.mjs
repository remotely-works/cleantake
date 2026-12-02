/**
 * Slack Bot notifier for PR videos (default target: private `#video-pr-updates` channel).
 * Idempotent per render job: updates the existing Slack message via `chat.update` if `slack_message_ts` is set.
 */
export function buildPrVideoBlocks({ repoFullName, prNumber, prTitle, prUrl, prAuthor, durationSeconds, reviewUrl, storyboardUrl, storyboardVersion, thumbnailUrl }) {
  const header = prNumber
    ? `*<${prUrl || "#"}|${repoFullName} #${prNumber}>* — ${prTitle || "Pull request update"}`
    : `*${repoFullName}* — Video ready`;
  const metaParts = [
    prAuthor ? `Author: ${prAuthor}` : null,
    durationSeconds ? `Duration: ${Math.round(durationSeconds)}s` : null,
    storyboardVersion ? `Storyboard v${storyboardVersion}` : null,
  ].filter(Boolean);

  const blocks = [
    { type: "section", text: { type: "mrkdwn", text: `${header}\n${metaParts.join("  ·  ")}` } },
  ];
  if (thumbnailUrl) {
    blocks.push({
      type: "image",
      image_url: thumbnailUrl,
      alt_text: `${repoFullName} PR #${prNumber || ""} video thumbnail`.trim(),
    });
  }
  const actions = [
    { type: "button", style: "primary", text: { type: "plain_text", text: "Watch & Review" }, url: reviewUrl },
  ];
  if (storyboardUrl) {
    actions.push({ type: "button", text: { type: "plain_text", text: "Inspect Storyboard" }, url: storyboardUrl });
  }
  blocks.push({ type: "actions", elements: actions });
  return blocks;
}

export async function postPrVideoToSlack(sql, { org, repo, job, reviewUrl, storyboardUrl = null, storyboardVersion = null, thumbnailUrl = null }, fetchImpl = fetch) {
  const token = process.env.SLACK_BOT_TOKEN;
  const channel = repo?.slack_channel_override || org?.slack_channel_id || process.env.SLACK_DEFAULT_CHANNEL_ID;
  if (!token || !channel) {
    return { skipped: true, reason: !token ? "SLACK_BOT_TOKEN not set" : "No Slack channel configured" };
  }
  if (repo && !repo.slack_notifications_enabled) {
    return { skipped: true, reason: "slack_notifications_enabled is off for this repository" };
  }

  const blocks = buildPrVideoBlocks({
    repoFullName: repo?.full_name || org.slug,
    prNumber: job.pr_number,
    prTitle: job.pr_title,
    prUrl: job.pr_url,
    prAuthor: job.pr_author,
    durationSeconds: job.duration_seconds,
    reviewUrl,
    storyboardUrl,
    storyboardVersion,
    thumbnailUrl,
  });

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
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8" },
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
