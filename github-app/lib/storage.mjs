import { readFile, stat } from "node:fs/promises";
import { connection } from "./runtime.mjs";

export async function storageRequest(config, path, options = {}) {
  const response = await fetch(`${config.supabaseUrl}/storage/v1${path}`, {
    ...options,
    headers: { apikey: config.supabaseServiceKey, Authorization: `Bearer ${config.supabaseServiceKey}`, "User-Agent": "cleantake-github-app", ...options.headers },
    signal: AbortSignal.timeout(180000), redirect: "error",
  });
  return response;
}

export async function uploadVideo(receipt) {
  const config = await connection();
  if (!config?.supabaseServiceKey) throw new Error("Run the Supabase storage setup before publishing a video.");
  const prefix = `${receipt.repository.replace("/", "-")}/pr-${receipt.number}/${receipt.headSha}`;
  const signed = {};
  for (const [kind, file, hash, extension, type] of [
    ["video", receipt.video, receipt.videoSha256, "mp4", "video/mp4"],
    ["thumbnail", receipt.thumbnail, receipt.thumbnailSha256, "jpg", "image/jpeg"],
  ]) {
    if ((await stat(file)).size > 49000000) throw new Error("The rendered artifact exceeds the private bucket's 49 MB limit.");
    const key = `${prefix}/${hash}.${extension}`;
    const path = `${config.bucket}/${key}`.split("/").map(encodeURIComponent).join("/");
    const response = await storageRequest(config, `/object/${path}`, {
      method: "POST", headers: { "Content-Type": type, "x-upsert": "true", "cache-control": "3600" }, body: await readFile(file),
    });
    if (!response.ok) throw new Error(`Private ${kind} upload failed: Supabase HTTP ${response.status}. Local artifacts are retained.`);
    const result = await storageRequest(config, `/object/sign/${path}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 604800 }),
    });
    if (!result.ok) throw new Error(`Signing the ${kind} link failed: Supabase HTTP ${result.status}.`);
    const value = await result.json();
    const relative = value.signedURL ?? value.signedUrl;
    if (typeof relative !== "string") throw new Error("Supabase did not return a signed artifact URL.");
    signed[`${kind}Url`] = relative.startsWith("http") ? relative : `${config.supabaseUrl}${relative.startsWith("/storage/v1/") ? "" : "/storage/v1"}${relative}`;
  }
  return { ...signed, expiresAt: Date.now() + 604800000, videoSha256: receipt.videoSha256, thumbnailSha256: receipt.thumbnailSha256, duration: receipt.duration, width: receipt.width, height: receipt.height, editorUrl: receipt.editorUrl, editorProjectId: receipt.editorProjectId, planning: receipt.planning };
}
