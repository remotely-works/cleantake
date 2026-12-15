import { artifactKey } from "./artifacts.mjs";
import { github, installationToken } from "./github.mjs";

export async function publishVideoArtifact(job, env) {
  const signal = AbortSignal.timeout(28000);
  let stage = "authorize";
  try {
    const token = await installationToken(job, env, signal);
    stage = "read MP4";
    const bucket = job.cloudStorage ? env.CLOUD_VIDEOS : env.VIDEOS;
    const video = await bucket.get(artifactKey(job, "video", job.result.videoSha256));
    if (!video) throw new Error("Missing MP4");

    stage = "reserve attachment";
    const name = "cleantake.mp4";
    const content_type = "video/mp4";
    const grant = await github(`/repositories/${job.repositoryId}/pulls/${job.number}/artifacts/attachment-uploads`, token, signal, {
      name, content_type, size: video.size,
    });
    if (!grant.upload_token) throw new Error("Missing upload grant");

    stage = "upload MP4";
    const upload = new URL("https://uploads.github.com/user-attachments/assets");
    upload.search = new URLSearchParams({ name, content_type, repository_id: String(job.repositoryId), upload_token: grant.upload_token });
    const response = await fetch(upload, {
      method: "POST", body: video.body, signal, redirect: "error",
      headers: {
        Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json",
        "Content-Type": "application/octet-stream", "User-Agent": "cleantake-github-app",
      },
    });
    if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
    const { url } = await response.json();
    if (!url) throw new Error("Missing attachment URL");

    stage = "publish artifact";
    await github(`/repos/${job.repository}/pulls/${job.number}/artifacts/CleanTake`, token, signal, {
      body: `## PR walkthrough\n\n${url}\n`, commit_oid: job.headSha,
    }, "PUT");
  } catch (error) {
    const reason = error.message?.match(/^GitHub HTTP \d{3}/)?.[0] ?? error.name;
    console.warn(`CleanTake artifact for ${job.repository}#${job.number} could not ${stage}: ${reason}. The watch link is unchanged.`);
  }
}
