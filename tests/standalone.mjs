import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const temp = await mkdtemp(join(tmpdir(), "cleantake-standalone-"));
try {
  execFileSync(process.execPath, ["scripts/build-plugins.mjs"], { cwd: repo });
  const plugin = join(temp, "plugin");
  await cp(join(repo, "dist/claude/plugin"), plugin, { recursive: true });
  const skill = join(plugin, "skills/cleantake");
  assert.deepEqual(await readdir(join(plugin, "skills")), ["cleantake"]);
  await readFile(join(skill, "assets/brands/remotely/assets/logo.svg"));
  const subject = join(temp, "subject");
  await mkdir(subject);
  const output = join(temp, "film.mp4");
  const env = { ...process.env, XDG_CACHE_HOME: join(temp, 'cache'), GIT_ALLOW_PROTOCOL: '' };
  const engine = execFileSync(process.execPath, [join(plugin, 'nanoframes.mjs')], { cwd: subject, env, encoding: 'utf8' }).trim();
  execFileSync(join(engine, "render"), ["24", output, "ffmpeg", "-v", "error", "-f", "lavfi",
    "-i", "testsrc2=size=128x72:rate=24:duration=1", "-f", "image2pipe", "-vcodec", "ppm", "-"], { cwd: subject });
  const stream = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-show_entries",
    "stream=codec_name,width,height,nb_read_frames", "-of", "json", output])).streams[0];
  assert.deepEqual([stream.codec_name, stream.width, stream.height, stream.nb_read_frames], ["h264", 128, 72, "24"]);
  assert.deepEqual(await readdir(subject), []);
  const report = execFileSync(join(engine, "sheet"), [output, join(temp, "sheet.png")], { encoding: "utf8" });
  assert.match(report, /128x72, 24\/1 fps, 1\.0 s, 24 frames/);
  assert.match(report, /sound: none/);
  assert.match(execFileSync(process.execPath, [join(engine, "browser/frames.mjs"), "--help"], { encoding: "utf8" }), /WIDTHxHEIGHT\[@SCALE\]/);
  for (const file of ["kits/motion.js", "kits/effects.css", "kits/components.json", "examples/launches.json"]) await readFile(join(engine, file));
  for (const file of ["assets/brands/cleantake/assets/cleantake-mark.svg",
    "examples/pr-update-bulk-invoice-export.mp4", "examples/pr-update-one-prompt.mp4", "examples/launch-select-mage.mp4"]) {
    await readFile(join(skill, file));
  }
  console.log("PASS isolated plugin export made a 24-frame film without a workspace install");
} finally {
  await rm(temp, { recursive: true, force: true });
}
