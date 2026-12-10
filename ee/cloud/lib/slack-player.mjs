import { createHmac, timingSafeEqual } from "node:crypto";
import { videoResponse } from "./storage.mjs";

export function isSharedPrVideo(job) {
  return Boolean(job?.pr_number && job.status === "completed" && job.slack_message_ts && job.output_storage_key);
}

export function playerKey(job) {
  return createHmac("sha256", process.env.SLACK_BOT_TOKEN).update(`slack-video:${job.id}:${job.output_sha256}`).digest("hex");
}

export async function slackPlayer(request, job, key) {
  if (!process.env.SLACK_BOT_TOKEN || job?.status !== "completed" || !job.output_storage_key || !job.output_sha256
    || !/^[a-f0-9]{64}$/.test(key) || !timingSafeEqual(Buffer.from(key), Buffer.from(playerKey(job)))) {
    return new Response("Not found", { status: 404 });
  }
  if (new URL(request.url).searchParams.has("media")) return videoResponse(job.output_storage_key, request);
  const poster = job.thumbnail_storage_key ? `/v1/renders/${encodeURIComponent(job.id)}/thumbnail` : "/icon.png";
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>cleantake video</title>
<style>
  html,body,video { margin:0; width:100%; height:100%; background:#151515; display:block }
  button,p { position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); margin:0; border:0; border-radius:24px;
    padding:12px 22px; background:#141414; color:white; font:600 16px/1.2 system-ui,sans-serif }
  button { cursor:pointer; box-shadow:0 0 0 2px white }
</style></head><body>
<video src="?media=1" controls playsinline preload="metadata" poster="${poster}" aria-label="PR update video"></video>
<button type="button" aria-label="Play video" hidden>▶ Play</button>
<p role="status" hidden>Playback unavailable. Open Watch &amp; review in the post.</p>
<script src="/slack-player.js" defer></script>
</body></html>`, {
    headers: {
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow",
      "Content-Security-Policy": "default-src 'none'; media-src 'self'; img-src 'self'; script-src 'self'; style-src 'unsafe-inline'",
    },
  });
}
