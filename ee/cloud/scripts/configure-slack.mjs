#!/usr/bin/env node
/**
 * Configure Slack Bot for #video-pr-updates:
 *   Reads SLACK_BOT_TOKEN from env (or stdin), resolves the private `#video-pr-updates`
 *   channel ID via Slack `conversations.list`, writes both into `ee/cloud/.env`, and updates
 *   `orgs.slack_channel_id` in Postgres for `remotely-works`.
 *
 * Usage:
 *   SLACK_BOT_TOKEN=xoxb-... node scripts/configure-slack.mjs [channel-name]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSql, closeSql } from "../db/client.mjs";

const cloudDir = fileURLToPath(new URL("..", import.meta.url));
const envPath = path.join(cloudDir, ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const idx = line.indexOf("=");
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    if (k && v && !process.env[k]) process.env[k] = v;
  }
}
const targetName = (process.argv[2] || "video-pr-updates").replace(/^#/, "");
const token = (process.env.SLACK_BOT_TOKEN || "").trim();
if (!token) {
  console.error("Pass SLACK_BOT_TOKEN=xoxb-... node scripts/configure-slack.mjs");
  process.exit(1);
}

let channelId = null;
let cursor = "";
do {
  const url = new URL("https://slack.com/api/conversations.list");
  url.searchParams.set("types", "private_channel,public_channel");
  url.searchParams.set("exclude_archived", "true");
  url.searchParams.set("limit", "200");
  if (cursor) url.searchParams.set("cursor", cursor);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json();
  if (!data.ok) throw new Error(`Slack conversations.list failed: ${data.error}`);
  const match = (data.channels || []).find((c) => c.name === targetName);
  if (match) { channelId = match.id; break; }
  cursor = data.response_metadata?.next_cursor || "";
} while (cursor);

if (!channelId) {
  throw new Error(`Channel #${targetName} not found. Invite the Slack bot to #${targetName} first (/invite @CleanTake Cloud) and rerun.`);
}

let content = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
for (const [k, v] of [["SLACK_BOT_TOKEN", token], ["SLACK_DEFAULT_CHANNEL_ID", channelId]]) {
  const re = new RegExp(`^${k}=.*$`, "m");
  if (re.test(content)) content = content.replace(re, `${k}=${v}`);
  else content += (content.endsWith("\n") || !content ? "" : "\n") + `${k}=${v}\n`;
}
writeFileSync(envPath, content, { mode: 0o600 });

const sql = getSql();
try {
  await sql`
    UPDATE orgs SET slack_channel_id = ${channelId}, slack_channel_name = ${"#" + targetName}, updated_at = NOW()
    WHERE slug = 'remotely-works'
  `;
} finally {
  await closeSql();
}
console.log(JSON.stringify({ ok: true, channel: `#${targetName}`, channel_id: channelId, saved_to: envPath }, null, 2));
