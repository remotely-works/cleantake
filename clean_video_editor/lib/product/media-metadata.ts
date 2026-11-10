import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { mediaStoragePath } from "./config";
import type { MediaFile, Version } from "./types";
import { bucket } from "./repository";

export async function inspectVideoFile(
  file: MediaFile,
): Promise<
  Partial<
    Pick<
      Version,
      "duration" | "width" | "height" | "frameRate" | "audioWaveform"
    >
  >
> {
  if (file.mime.startsWith("image/")) {
    const { default: sharp } = await import("sharp");
    const dimensions = await sharp(path.join(mediaStoragePath, "objects", file.key)).metadata();
    return { width: dimensions.width, height: dimensions.height };
  }
  if (
    (!file.mime.startsWith("video/") && !file.mime.startsWith("audio/")) ||
    file.mime === "video/youtube"
  )
    return {};
  try {
    const { stdout } = await promisify(execFile)("ffprobe", [
      "-v",
      "error",
      "-select_streams",
      file.mime.startsWith("audio/") ? "a:0" : "v:0",
      "-show_entries",
      "stream=width,height,avg_frame_rate:format=duration",
      "-of",
      "json",
      path.join(mediaStoragePath, "objects", file.key),
    ]);
    const metadata = JSON.parse(stdout);
    const stream = metadata.streams?.[0];
    if (!stream) return {};
    const [numerator, denominator] = String(stream.avg_frame_rate)
      .split("/")
      .map(Number);
    const frameRate = numerator / denominator;
    let audioWaveform: MediaFile | undefined;
    if (file.mime.startsWith("audio/")) {
      const key = `waveforms/${file.key}.png`;
      let waveform = await bucket().head(key);
      if (!waveform) {
        const result = await promisify(execFile)(
          "ffmpeg",
          [
            "-v",
            "error",
            "-i",
            path.join(mediaStoragePath, "objects", file.key),
            "-filter_complex",
            "aformat=channel_layouts=mono,showwavespic=s=1024x160:colors=0xb0b0b0",
            "-frames:v",
            "1",
            "-f",
            "image2pipe",
            "-vcodec",
            "png",
            "-",
          ],
          { encoding: "buffer", maxBuffer: 2 * 1024 * 1024, timeout: 120000 },
        );
        waveform = await bucket().put(key, result.stdout, {
          httpMetadata: { contentType: "image/png" },
        });
      }
      audioWaveform = {
        key,
        name: "waveform.png",
        mime: "image/png",
        size: waveform.size,
        url: `/api/media/${key}`,
      };
    }
    return {
      duration: Number(metadata.format?.duration) || 0,
      width: Number(stream.width) || 0,
      height: Number(stream.height) || 0,
      ...(Number.isFinite(frameRate) && frameRate > 0 ? { frameRate } : {}),
      ...(audioWaveform ? { audioWaveform } : {}),
    };
  } catch {
    return {};
  }
}
