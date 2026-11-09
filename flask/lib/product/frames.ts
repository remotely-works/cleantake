import { mediaEngineUrl } from "./config";
import { uploadFile } from "./service";
import { get, list, save, ProductError } from "./repository";
import { identifier, type MediaFile, type Stroke, type Version } from "./types";
export type FrameJob = {
  id: string;
  type: "frame";
  versionId: string;
  timestamp: number;
  strokes: Stroke[];
  sourceFile?: MediaFile;
  status: "pending" | "working" | "ready" | "failed";
  frame?: MediaFile;
  error?: string;
  createdAt: string;
};
export async function frameJob(
  versionId: string,
  timestamp: number,
  strokes: Stroke[] = [],
  origin?: string,
  sourceFile?: MediaFile,
) {
  const version = await get<Version>("versions", versionId);
  const time = sourceFile
    ? Math.max(0, timestamp)
    : Math.max(0, Math.min(timestamp, version.duration || timestamp));
  const jobs = await list<FrameJob>("jobs");
  const cached = jobs.find(
    (job) =>
      job.versionId === versionId &&
      job.sourceFile?.key === sourceFile?.key &&
      Math.abs(job.timestamp - time) < 0.01 &&
      JSON.stringify(job.strokes) === JSON.stringify(strokes) &&
      job.status === "ready",
  );
  if (cached) return cached;
  const engine = mediaEngineUrl;
  if (engine && origin) {
    try {
      const response = await fetch(engine + "/frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: new URL(
            (sourceFile || version.proxyFile || version.file).url,
            origin,
          ).href,
          timestamp: time,
          strokes,
        }),
      });
      if (!response.ok) throw new Error("Native frame extraction failed");
      const file = await uploadFile(
        await response.blob(),
        `frame-${time.toFixed(3)}.png`,
        "image/png",
      );
      const completed: FrameJob = {
        id: identifier(),
        type: "frame" as const,
        versionId,
        timestamp: time,
        strokes,
        sourceFile,
        status: "ready" as const,
        frame: file,
        createdAt: new Date().toISOString(),
      };
      await save("jobs", completed);
      return completed;
    } catch {}
  }
  const job: FrameJob = {
    id: identifier(),
    type: "frame",
    versionId,
    sourceFile,
    timestamp: time,
    strokes,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  await save("jobs", job);
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const current = await get<FrameJob>("jobs", job.id);
    if (current.status === "ready" || current.status === "failed")
      return current;
  }
  return job;
}
