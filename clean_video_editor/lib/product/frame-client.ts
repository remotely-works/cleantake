import type { FrameJob } from "./frames";
import type { WorkspaceState, Version } from "./types";
let processing = false;
function frameBlob(version: Version, job: FrameJob): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const sourceFile = job.sourceFile || version.proxyFile || version.file;
    const image = sourceFile.mime.startsWith("image/") ? new Image() : null;
    if (image) image.crossOrigin = "anonymous";
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.preload = "auto";
    const timer = setTimeout(
      () => done(new Error("The video frame could not be decoded")),
      15000,
    );
    let settled = false;
    function done(error?: Error, blob?: Blob) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      if (image) image.src = "";
      if (error) reject(error);
      else if (blob) resolve(blob);
    }
    function draw() {
      if (settled) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = image?.naturalWidth || video.videoWidth;
        canvas.height = image?.naturalHeight || video.videoHeight;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas unavailable");
        context.drawImage(image || video, 0, 0);
        context.lineCap = "round";
        context.lineJoin = "round";
        for (const stroke of job.strokes) {
          context.strokeStyle = stroke.color;
          context.lineWidth = (stroke.width * canvas.width) / 1000;
          context.beginPath();
          stroke.points.forEach((p, i) =>
            i
              ? context.lineTo(
                  (p.x / 1000) * canvas.width,
                  (p.y / 1000) * canvas.height,
                )
              : context.moveTo(
                  (p.x / 1000) * canvas.width,
                  (p.y / 1000) * canvas.height,
                ),
          );
          context.stroke();
        }
        canvas.toBlob(
          (blob) =>
            blob
              ? done(undefined, blob)
              : done(new Error("Frame export failed")),
          "image/png",
        );
      } catch (error) {
        done(error instanceof Error ? error : new Error("Frame export failed"));
      }
    }
    video.onloadedmetadata = () => {
      video.currentTime = Math.max(
        0,
        Math.min(job.timestamp, video.duration - 0.001),
      );
    };
    video.onloadeddata = () => {
      if (job.timestamp === 0) draw();
    };
    video.onseeked = draw;
    video.onerror = () =>
      done(new Error("This media source does not support frame extraction"));
    if (image) {
      image.onload = draw;
      image.onerror = () => done(new Error("This image could not be decoded"));
      image.src = sourceFile.url;
    } else video.src = sourceFile.url;
  });
}
export async function processFrameJobs(data: WorkspaceState) {
  if (processing) return;
  processing = true;
  try {
    const response = await fetch("/api/jobs");
    if (!response.ok) return;
    const jobs = (await response.json()) as FrameJob[];
    for (const job of jobs) {
      const version = data.versions.find((v) => v.id === job.versionId);
      if (!version) continue;
      const claim = await fetch(`/api/jobs/${job.id}`, { method: "POST" });
      if (claim.status !== 200) continue;
      try {
        const blob = await frameBlob(version, job);
        const form = new FormData();
        form.append("file", blob, `frame-${job.timestamp.toFixed(3)}.png`);
        form.append("attachment", "1");
        const uploaded = await fetch("/api/upload", {
          method: "POST",
          body: form,
        }).then((r) => r.json());
        await fetch(`/api/jobs/${job.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "ready", frame: uploaded }),
        });
      } catch (error) {
        await fetch(`/api/jobs/${job.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "failed",
            error:
              error instanceof Error
                ? error.message
                : "Frame extraction failed",
          }),
        });
      }
    }
  } finally {
    processing = false;
  }
}
