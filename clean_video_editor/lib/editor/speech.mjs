import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
const execute = promisify(execFile);
export async function transcribe(file) {
  const wav = file + ".wav",
    base = file + ".transcript";
  await execute(
    "ffmpeg",
    ["-v", "error", "-y", "-i", file, "-ar", "16000", "-ac", "1", wav],
    { timeout: 60000 },
  );
  await execute(
    "whisper-cli",
    [
      "-m",
      process.env.WHISPER_MODEL ||
        path.join(homedir(), ".cache/whisper/ggml-base.en.bin"),
      "-f",
      wav,
      "-otxt",
      "-of",
      base,
      "-nt",
    ],
    { timeout: 120000, maxBuffer: 2 * 1024 * 1024 },
  );
  return (await readFile(base + ".txt", "utf8")).trim();
}
