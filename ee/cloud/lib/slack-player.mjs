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
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>cleantake video</title><style>html,body,video{margin:0;width:100%;height:100%;background:#000;display:block}</style></head><body><video src="?media=1" controls autoplay playsinline preload="metadata" aria-label="PR update video"></video></body></html>`, {
    headers: {
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors https://slack.com https://*.slack.com",
    },
  });
}
