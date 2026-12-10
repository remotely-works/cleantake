import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { profile as defaultProfile, run, voiceKey } from "./runtime.mjs";

export function captionCues(alignment) {
  const chars = alignment?.characters ?? [];
  const starts = alignment?.character_start_times_seconds ?? [];
  if (starts.length !== chars.length) return [];
  let text = "", start = 0;
  const cues = [];
  for (const [i, ch] of chars.entries()) {
    if (!text && !ch.trim()) continue;
    if (!text) start = starts[i];
    text += ch;
    if (i === chars.length - 1 || (!chars[i + 1]?.trim() && (text.length >= 64 || /[.!?…]$/u.test(text)))) {
      cues.push({ start, text: text.trim() });
      text = "";
    }
  }
  if (text.trim()) cues.push({ start, text: text.trim() });
  return cues;
}

export async function narration(project, scenes, selectedProfile = defaultProfile) {
  const profile = selectedProfile;
  const folder = join(project, "audio/a");
  await mkdir(join(folder, "raw"), { recursive: true });
  const key = await voiceKey();
  const clips = [];
  for (const [index, scene] of scenes.entries()) {
    const hash = createHash("sha256").update(profile.voice + scene.narration).digest("hex").slice(0, 20);
    const raw = join(folder, "raw", `${hash}.json`);
    const wave = join(folder, `line-${index + 1}.wav`);
    let take;
    try { take = JSON.parse(await readFile(raw, "utf8")); }
    catch (error) {
      if (error.code !== "ENOENT") throw error;
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${profile.voice}/with-timestamps?output_format=mp3_44100_128`, {
        method: "POST", headers: { "xi-api-key": key, "Content-Type": "application/json", "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" },
        body: JSON.stringify({ text: scene.narration, model_id: "eleven_v4", language_code: "en" }),
        signal: AbortSignal.timeout(120000),
      });
      if (!response.ok) throw new Error(`${profile.narrator} narration failed: ElevenLabs HTTP ${response.status}. No alternate voice will be used.`);
      take = await response.json();
      if (!take.audio_base64) throw new Error("ElevenLabs returned an empty take.");
      await writeFile(raw + ".tmp", JSON.stringify(take), { mode: 0o600 });
      await rename(raw + ".tmp", raw);
    }
    await run("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000", "-ac", "1", wave], { input: Buffer.from(take.audio_base64, "base64"), timeout: 120000 });
    const decoded = JSON.parse((await run("ffprobe", ["-v", "error", "-show_format", "-of", "json", wave])).stdout);
    const duration = Number(decoded.format.duration);
    if (!Number.isFinite(duration) || duration <= 0) throw new Error(`Narration line ${index + 1} has no readable audio.`);
    clips.push({ src: `audio/a/line-${index + 1}.wav`, duration, captions: captionCues(take.alignment ?? take.normalized_alignment), voiceId: profile.voice });
  }
  await writeFile(join(folder, "lines.txt"), scenes.map(scene => scene.narration).join("\n") + "\n");
  return clips;
}
