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
  if (!existsSync(path.join(repository, file))) continue;
  const target = path.join(home, file);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(path.join(repository, file), target);
}
const skill = path.join(installed, "skills/cleantake");
const env = { ...process.env, CLEANTAKE_PROJECTS: path.join(home, "Cleantake-projects"), CLEAN_VIDEO_URL: "http://127.0.0.1:9", DO_NOT_TRACK: "1" };
delete env.NANOFRAMES_DIR;

const setup = execFileSync("bash", [path.join(skill, "scripts/setup.sh")], { encoding: "utf8", env });
const python = setup.match(/^PY=(.+)$/m)[1];
assert(realpathSync(setup.match(/^NF=(.+)$/m)[1]).startsWith(realpathSync(skill)), "the Nanoframes engine must come from the copied plugin, not the repository");
assert(existsSync(path.join(setup.match(/^DOCS=(.+)$/m)[1], "authoring.md")), "setup must print the Nanoframes docs folder");
assert(existsSync(path.join(setup.match(/^KITS=(.+)$/m)[1], "motion.js")), "setup must print the Nanoframes kits folder");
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
  // Shorten starter to 1 second (30 frames) so standalone render & final audit stay fast
  const shortPlan = {
    size: [1920, 1080],
    fps: 30,
    scenes: [
      { id: "opening", src: "scenes/opening.html", motion: "scenes/opening-motion.js", duration: 15, poses: { title: 0 }, props: { totalFrames: 30 } },
      { id: "message", after: "opening", src: "scenes/message.html", motion: "scenes/message-motion.js", duration: 15, poses: { beat: 0 }, props: { totalFrames: 30 } },
    ],
    audio: [],
  };
  await writeFile(path.join(project, "edit/shot-plan.json"), JSON.stringify(shortPlan, null, 2) + "\n");

  assert.match(cleantake("preview", project, "--candidate", "a", "--at", "0,0.5"), /nothing was sealed/);
  assert.deepEqual(JSON.parse(await readFile(path.join(project, "out/preview/a-findings.json"), "utf8")), [], "the starter must pass check without diagnostics");
  assert(existsSync(path.join(project, "out/preview/a/boards/sheet.png")), "preview must write pose boards");
  assert(existsSync(path.join(project, "out/preview/a/sample/sheet.png")), "preview --at must write sampled motion sheet");

  const sfxList = cleantake("sfx", "list", "--query", "click");
  assert.match(sfxList, /mac-click|click-soft/, "sfx list/search must work through video_project.py");

  // Verify storyboard push produces infinite-canvas index.html (+ storyboard.figcraft when figcraft-cli is present)
  await writeFile(path.join(project, "storyboard/screens.json"), JSON.stringify({
    app: "Standalone",
    platform: "Web",
    device: { kind: "mac", width: 1280, height: 720, cornerRadius: 14 },
    screens: [{ id: "01-home", title: "1. Home", flow: "Opening screen", components: ["Hero"] }],
  }, null, 2));
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=#222222:s=320x180:d=1", "-frames:v", "1", path.join(project, "storyboard/captures/01-home.png")]);
  cleantake("storyboard", "push", path.join(project, "storyboard"));
  assert(existsSync(path.join(project, "storyboard/index.html")), "storyboard push must emit zero-dependency HTML infinite canvas");
  const hasFigcraft = Boolean(setup.match(/^FIGCRAFT=(.+)$/m)?.[1]);
  if (hasFigcraft) {
    assert(existsSync(path.join(project, "storyboard/storyboard.figcraft")), "storyboard push must emit storyboard.figcraft by default when figcraft-cli is installed");
    const infoOut = cleantake("storyboard", "info", path.join(project, "storyboard/storyboard.figcraft"));
    assert.match(infoOut, /Standalone Storyboard/);
  }
  cleantake("storyboard", "pull", path.join(project, "storyboard/storyboard.json"), "--out", path.join(project, "assets/screens"));
  assert(existsSync(path.join(project, "assets/screens/01-home.png")), "storyboard pull must export screens");

  const concepts = path.join(home, "concepts.json");
  await writeFile(concepts, JSON.stringify({
    a: {
      title: "Standalone check",
      approach: "One short Nanoframes film proves the pipeline without the editor.",
      honest_read: "A 1-second test film; pacing is not under review.",
      casting: {},
      shots: ["Title card", "Proof beat"],
      cta: { kind: "try", line: "Run the standalone check", target: "npm run test:standalone", evidence: "package.json" },
    },
  }));
  cleantake("seal", project, "--request", "standalone check", "--concepts", concepts);
  const [batch] = await readdir(path.join(project, "history/batches"));
  cleantake("render", project, "--batch", batch);

  const beforeReview = cleantake("studio", project, "--batch", batch, "--candidate", "a", "--no-open");
  assert.match(beforeReview, /clean_video is not running .*showing the rendered video instead/);
  assert.match(beforeReview, /^video: file:\/\/.*\/a\.mp4$/m);

  const cover = path.join(project, "thumbnails/a");
  await mkdir(cover, { recursive: true });
  await writeFile(
    path.join(cover, "index.html"),
    '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Thumbnail</title><style>html,body{margin:0;width:1920px;height:1080px;display:grid;place-items:center;background:#111;color:#fff;font:600 96px sans-serif}</style></head><body><div>Standalone check</div></body></html>',
  );
  cleantake("thumbnail", project, "--batch", batch, "--candidate", "a", "--reason", "the title card itself", "--at", "0.5");

  const afterReview = cleantake("studio", project, "--batch", batch, "--candidate", "a", "--no-open");
  assert.match(afterReview, /clean_video is not running .*showing the review page instead/);
  assert.match(afterReview, new RegExp(`^review: file://.*/out/reviews/${batch}\\.html$`, "m"));

  cleantake("decide", project, "--stage", "draft", "--kind", "select", "--batch", batch, "--candidate", "a", "--actor-kind", "test", "--reviewer", "standalone", "--reason", "verified standalone render");
  const finalOut = cleantake("final", project, "--scale", "1");
  const [finalMp4, finalJpg] = finalOut.trim().split("\n");
  assert(existsSync(finalMp4), "final must produce packaged MP4");
  assert(existsSync(finalJpg), "final must produce matching JPG thumbnail");

  assert.deepEqual(await readdir(path.join(home, "repo")), [], "cleantake must write nothing into the subject repository");
  assert.equal(JSON.parse(await readFile(path.join(project, "project.json"), "utf8")).subject.path, realpathSync(path.join(home, "repo")));
  console.log("PASS a copy of plugin/ alone installs Nanoframes, inits, previews, seals, renders, thumbnails, decides, and audits a final film with the editor stopped");
} finally {
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
