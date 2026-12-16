import { createHmac, timingSafeEqual } from "node:crypto";
import { videoResponse } from "./storage.mjs";

export function isSharedPrVideo(job) {
  const sharedSource = job?.pr_number || (job?.renderer_job_id && job.audit_json?.recap);
  return Boolean(sharedSource && job.status === "completed" && job.slack_message_ts && job.output_storage_key);
}

export function playerKey(job) {
  return createHmac("sha256", process.env.SLACK_BOT_TOKEN).update(`slack-video:${job.id}:${job.output_sha256}`).digest("hex");
}

export async function signedVideoResponse(request, job, key) {
  if (!process.env.SLACK_BOT_TOKEN || job?.status !== "completed" || !job.output_storage_key || !job.output_sha256
    || !/^[a-f0-9]{64}$/.test(key) || !timingSafeEqual(Buffer.from(key), Buffer.from(playerKey(job)))) {
    return new Response("Not found", { status: 404 });
  }
  return videoResponse(job.output_storage_key, request);
}
