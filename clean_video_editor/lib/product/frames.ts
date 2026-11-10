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
  status: "ready";
  frame: MediaFile;
  createdAt: string;
};
const pending = new Map<string, Promise<FrameJob>>();
export async function frameJob(
  versionId: string,
  timestamp: number,
  strokes: Stroke[] = [],
  origin?: string,
  sourceFile?: MediaFile,
) {
  if (!Number.isFinite(timestamp) || timestamp < 0) throw new ProductError("Choose a valid frame time");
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
      job.status === "ready" && Boolean(job.frame),
  );
  if (cached) return cached;
  const key = JSON.stringify([versionId, sourceFile?.key, time, strokes]);
  if (pending.has(key)) return pending.get(key)!;
  const request = (async (): Promise<FrameJob> => {
    if (!mediaEngineUrl || !origin) throw new ProductError("Native frame extraction is unavailable", 503);
    let response: Response;
    try {
      response = await fetch(mediaEngineUrl + "/frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          url: new URL((sourceFile || version.proxyFile || version.file).url, origin).href,
          timestamp: time,
          strokes,
        }),
      });
    } catch {
      throw new ProductError("Native frame extraction is unavailable. Check the media service.", 503);
    }
    if (!response.ok) throw new ProductError("Native frame extraction failed", 502);
    const file = await uploadFile(await response.blob(), `frame-${time.toFixed(3)}.png`, "image/png");
    return save("jobs", {
      id: identifier(), type: "frame", versionId, timestamp: time, strokes, sourceFile,
      status: "ready", frame: file, createdAt: new Date().toISOString(),
    } satisfies FrameJob);
  })();
  pending.set(key, request);
  try { return await request; }
  finally { pending.delete(key); }
}
