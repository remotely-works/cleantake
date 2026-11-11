import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repository = fileURLToPath(new URL("..", import.meta.url));
const home = await mkdtemp(path.join(tmpdir(), "cleantake-standalone-"));
const installed = path.join(home, "plugin");
for (const file of execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "plugin"], { cwd: repository, encoding: "utf8" }).split("\0").filter(Boolean)) {
  const target = path.join(home, file);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(path.join(repository, file), target);
}
const skill = path.join(installed, "skills/cleantake");
const env = { ...process.env, CLEANTAKE_PROJECTS: path.join(home, "Cleantake-projects"), CLEAN_VIDEO_URL: "http://127.0.0.1:9", DO_NOT_TRACK: "1" };
const setup = execFileSync("bash", [path.join(skill, "scripts/setup.sh")], { encoding: "utf8", env });
const python = setup.match(/^PY=(.+)$/m)[1];
assert(realpathSync(setup.match(/^HF=(.+)$/m)[1]).startsWith(realpathSync(skill)), "the engine must come from the copied plugin, not the repository");
assert(existsSync(path.join(setup.match(/^DOCS=(.+)$/m)[1], "hyperframes/references/review.md")), "setup must print the engine docs the skill reads");
assert.equal(setup.match(/^PROJECTS=(.+)$/m)[1], env.CLEANTAKE_PROJECTS, "setup must print the projects folder");
{
  const { CLEANTAKE_PROJECTS, ...unset } = env;
  const chooser = { ...unset, XDG_CONFIG_HOME: path.join(home, "config") };
  const runSetup = (...args) => execFileSync("bash", [path.join(skill, "scripts/setup.sh"), ...args], { encoding: "utf8", env: chooser, stdio: ["ignore", "pipe", "pipe"] });
  assert.match(runSetup(), /^PROJECTS_SOURCE=default$/m, "an unchosen folder must say so, so /cleantake asks once");
  const chosen = path.join(home, "Chosen films");
  assert.match(runSetup("--projects", chosen), new RegExp(`^PROJECTS=${realpathSync(home)}/Chosen films\nPROJECTS_SOURCE=saved$`, "m"));
  assert.match(runSetup(), /^PROJECTS_SOURCE=saved$/m, "the chosen folder must persist for later runs");
}
const project = path.join(env.CLEANTAKE_PROJECTS, "repo/standalone");
await mkdir(path.join(home, "repo"), { recursive: true });

function cleantake(...args) {
  const result = spawnSync(python, [path.join(skill, "scripts/video_project.py"), ...args], { cwd: path.join(home, "repo"), env, encoding: "utf8" });
  assert.equal(result.status, 0, `${args[0]} failed:\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}

try {
  const narration = path.join(home, "narration");
  await mkdir(path.join(narration, "raw"), { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-c:a", "libmp3lame", path.join(narration, "raw/t1.mp3")]);
  execFileSync(python, [path.join(skill, "scripts/tts_elevenlabs.py"), "rebuild", narration], { env, stdio: "pipe" });
  assert(existsSync(path.join(narration, "t1.wav")), "setup must install what the narration tools import");

  cleantake("init", project, "--brief", "Standalone check", "--mode", "lucky");
  assert.match(cleantake("preview", project, "--candidate", "a", "--at", "1,5"), /nothing was sealed/);
  assert.deepEqual(JSON.parse(await readFile(path.join(project, "out/preview/a-findings.json"), "utf8")), [], "the starter must pass check without warnings");
  assert(existsSync(path.join(project, "out/preview/a/frame-01-at-5s.png")), "preview must write the requested frames");
  const concepts = path.join(home, "concepts.json");
  await writeFile(concepts, JSON.stringify({ a: {
    title: "Standalone check", approach: "One title card proves the pipeline without the editor.", honest_read: "A static card; pacing is not under review.",
    casting: {}, shots: ["Title card"], pack: "product",
    cta: { kind: "try", line: "Run the standalone check", target: "npm run test:standalone", evidence: "package.json" },
  } }));
  cleantake("seal", project, "--request", "standalone check", "--concepts", concepts);
  const [batch] = await readdir(path.join(project, "history/batches"));
  cleantake("render", project, "--batch", batch);

  const beforeReview = cleantake("studio", project, "--batch", batch, "--candidate", "a", "--no-open");
  assert.match(beforeReview, /clean_video is not running .*showing the rendered video instead/);
  assert.match(beforeReview, /^video: file:\/\/.*\/a\.mp4$/m);

  const cover = path.join(project, "thumbnails/a");
  await mkdir(cover, { recursive: true });
  await writeFile(path.join(cover, "index.html"), '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Thumbnail</title><style>html,body{margin:0}#cover{width:100%;height:100%;display:grid;place-items:center;background:#111;color:#fff;font:600 96px sans-serif}</style></head><body><div id="cover" data-composition-id="cover" data-width="1920" data-height="1080" data-duration="1" data-no-timeline>Standalone check</div></body></html>');
  cleantake("thumbnail", project, "--batch", batch, "--candidate", "a", "--reason", "the title card itself", "--at", "1");

  const afterReview = cleantake("studio", project, "--batch", batch, "--candidate", "a", "--no-open");
  assert.match(afterReview, /clean_video is not running .*showing the review page instead/);
  assert.match(afterReview, new RegExp(`^review: file://.*/out/reviews/${batch}\\.html$`, "m"));
  assert.deepEqual(await readdir(path.join(home, "repo")), [], "cleantake must write nothing into the subject repository");
  assert.equal(JSON.parse(await readFile(path.join(project, "project.json"), "utf8")).subject.path, realpathSync(path.join(home, "repo")));
  console.log("PASS a copy of plugin/ alone installs, inits, seals, renders, thumbnails and presents a film in the projects folder with the editor stopped");
} finally {
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
