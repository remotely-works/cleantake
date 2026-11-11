import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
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
const env = { ...process.env, CLEAN_VIDEO_URL: "http://127.0.0.1:9", DO_NOT_TRACK: "1" };
const setup = execFileSync("bash", [path.join(skill, "scripts/setup.sh")], { encoding: "utf8", env });
const python = setup.match(/^PY=(.+)$/m)[1];
assert(realpathSync(setup.match(/^HF=(.+)$/m)[1]).startsWith(realpathSync(skill)), "the engine must come from the copied plugin, not the repository");
assert(existsSync(path.join(setup.match(/^DOCS=(.+)$/m)[1], "hyperframes/references/review.md")), "setup must print the engine docs the skill reads");
const project = path.join(home, ".cleantake/standalone");

function cleantake(...args) {
  const result = spawnSync(python, [path.join(skill, "scripts/video_project.py"), ...args], { cwd: home, env, encoding: "utf8" });
  assert.equal(result.status, 0, `${args[0]} failed:\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}

try {
  cleantake("init", project, "--brief", "Standalone check", "--mode", "lucky");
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
  console.log("PASS a copy of plugin/ alone installs, inits, seals, renders, thumbnails and presents a film with the editor stopped");
} finally {
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
