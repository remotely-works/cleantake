import { readFile } from "node:fs/promises";
import { connection } from "./runtime.mjs";

/**
 * Uploads the packaged video and thumbnail of a leased job to the Worker's private R2 storage.
 * Returns the completion result; the Worker checks that both files exist before publishing.
 */
export async function uploadVideo(receipt, job) {
  const config = await connection();
  if (!config?.workerUrl || !config.runnerToken) throw new Error("Run the runner setup before publishing a video.");
  for (const [kind, file, sha256, type] of [
    ["video", receipt.video, receipt.videoSha256, "video/mp4"],
    ["thumbnail", receipt.thumbnail, receipt.thumbnailSha256, "image/jpeg"],
  ]) {
    const body = await readFile(file);
    if (body.length > 95 * 1024 * 1024) throw new Error(`The rendered ${kind} exceeds the 95 MiB upload limit.`);
    const response = await fetch(`${config.workerUrl}/api/jobs/${job.id}/artifacts/${kind}`, {
      method: "PUT", body, redirect: "error", signal: AbortSignal.timeout(300000),
      headers: { Authorization: `Bearer ${config.runnerToken}`, "Content-Type": type, "User-Agent": "cleantake-github-app", "X-Cleantake-Lease": job.leaseId, "X-Cleantake-Sha256": sha256 },
    });
    if (!response.ok) throw new Error(`Private ${kind} upload failed: HTTP ${response.status}. Local artifacts are retained.`);
  }
  return { expiresAt: Date.now() + 604800000, videoSha256: receipt.videoSha256, thumbnailSha256: receipt.thumbnailSha256, duration: receipt.duration, width: receipt.width, height: receipt.height, editorUrl: receipt.editorUrl, editorProjectId: receipt.editorProjectId, planning: receipt.planning };
}
