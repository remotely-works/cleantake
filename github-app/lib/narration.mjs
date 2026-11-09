import { createHash } from "node:crypto";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { environment, profile as defaultProfile, run, voiceKey } from "./runtime.mjs";
import { videoTiming } from "../src/video-request.mjs";

export async function narration(project, scenes, selectedProfile = defaultProfile) {
  const profile = selectedProfile;
  const { voiceRoom } = videoTiming(profile.duration);
  const folder = join(project, "audio/a");
  await mkdir(join(folder, "raw"), { recursive: true });
  const key = await voiceKey();
  const clips = [];
  for (const [index, scene] of scenes.entries()) {
    const hash = createHash("sha256").update(profile.voice + scene.narration).digest("hex").slice(0, 20);
    const raw = join(folder, "raw", `${hash}.mp3`);
    const wave = join(folder, `line-${index + 1}.wav`);
    try { await stat(raw); }
    catch (error) {
      if (error.code !== "ENOENT") throw error;
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${profile.voice}?output_format=mp3_44100_128`, {
        method: "POST", headers: { "xi-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({ text: scene.narration, model_id: "eleven_v4", language_code: "en" }),
        signal: AbortSignal.timeout(120000),
      });
      if (!response.ok) throw new Error(`${profile.narrator} narration failed: ElevenLabs HTTP ${response.status}. No alternate voice will be used.`);
      await writeFile(raw, Buffer.from(await response.arrayBuffer()), { flag: "wx" });
    }
    const info = JSON.parse((await run("ffprobe", ["-v", "error", "-show_format", "-of", "json", raw])).stdout);
    const duration = Number(info.format.duration);
    const speed = Math.max(1, duration / voiceRoom);
    if (!Number.isFinite(duration) || duration <= 0 || speed > 1.22) throw new Error(`Narration line ${index + 1} does not fit its scene. Keep the paid raw audio and shorten the script.`);
    const env = await environment();
    await run("ffmpeg", ["-v", "error", "-y", "-i", raw, "-af", `atempo=${speed},loudnorm=I=-16:TP=-1.5:LRA=11`, "-ar", "48000", "-ac", "1", wave], { env, timeout: 120000 });
    const decoded = JSON.parse((await run("ffprobe", ["-v", "error", "-show_format", "-of", "json", wave])).stdout);
    clips.push({ src: `audio/a/line-${index + 1}.wav`, duration: Number(decoded.format.duration), voiceId: profile.voice });
  }
  await writeFile(join(folder, "lines.txt"), scenes.map(scene => scene.narration).join("\n") + "\n");
  return clips;
}
