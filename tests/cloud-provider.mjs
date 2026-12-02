import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
const execFileAsync = promisify(execFile);
import http from "node:http";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repository = fileURLToPath(new URL("..", import.meta.url));
const skill = path.join(repository, "plugin/skills/cleantake");
const home = await mkdtemp(path.join(tmpdir(), "cleantake-cloud-test-"));

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

// Pre-build realistic WAV and MP4 fixtures using ffmpeg
const sampleWavPath = path.join(home, "fixture.wav");
execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-ar", "48000", "-ac", "1", sampleWavPath]);
const sampleWav = await readFile(sampleWavPath);

const sampleMp4Path = path.join(home, "fixture.mp4");
execFileSync("ffmpeg", [
  "-v", "error",
  "-f", "lavfi", "-i", "color=c=#191918:s=1920x1080:d=1:r=30",
  "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo:d=1",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", sampleMp4Path,
]);
const sampleMp4 = await readFile(sampleMp4Path);

const sampleMp44kPath = path.join(home, "fixture-4k.mp4");
execFileSync("ffmpeg", [
  "-v", "error",
  "-f", "lavfi", "-i", "color=c=#191918:s=3840x2160:d=1:r=30",
  "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo:d=1",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", sampleMp44kPath,
]);
const sampleMp44k = await readFile(sampleMp44kPath);

const brandLight = Buffer.from(JSON.stringify({
  name: "acme-light",
  color: { ground: "#ffffff", deep: "#f5f5f5", card: "#fafafa", line: "#dddddd", mute: "#555555", ink: "#111111", accent: "#6e56cf", accent2: "#0f7b6c" },
  type: { display: { face: "Inter", weight: 600, tracking: -0.02 }, text: { face: "Inter", weight: 400, tracking: 0 }, mono: { face: "Geist Mono", weight: 400, tracking: 0 } },
}, null, 2));
const brandCss = Buffer.from(":root { --progress-color: #6e56cf; }\n");

const SECRET_TOKEN = "ct_live_test_secret_token_do_not_leak";
let tokenPolls = 0;
let logoutCalled = false;
const storedStoryboards = new Map();
const renderJobs = new Map();

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const jsonReply = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const authed = () => req.headers.authorization === `Bearer ${SECRET_TOKEN}`;

  if (req.method === "POST" && url.pathname === "/v1/auth/device") {
    return jsonReply(200, {
      device_code: "dev_code_123",
      user_code: "ACME-4242",
      verification_uri: `${baseUrl}/activate`,
      interval: 0.05,
    });
  }
  if (req.method === "POST" && url.pathname === "/v1/auth/token") {
    tokenPolls += 1;
    if (tokenPolls < 2) return jsonReply(200, { status: "pending" });
    return jsonReply(200, {
      access_token: SECRET_TOKEN,
      org: "acme-corp",
      user: "jan@acme.dev",
      expires_at: "2099-01-01T00:00:00Z",
    });
  }
  if (!authed()) return jsonReply(401, { error: "Unauthorized" });

  if (req.method === "POST" && url.pathname === "/v1/auth/logout") {
    logoutCalled = true;
    return jsonReply(200, { ok: true });
  }
  if (req.method === "GET" && url.pathname === "/v1/org/config") {
    return jsonReply(200, {
      org: "acme-corp",
      defaults: { theme: "light" },
      voice: { default: "sarah" },
      cta: { kind: "try", target: "https://acme.dev" },
      policy: { musicOptIn: true },
      brand: {
        name: "acme",
        files: [
          { path: "look-light.json", content_base64: brandLight.toString("base64"), sha256: sha256(brandLight) },
          { path: "look-dark.json", content_base64: brandLight.toString("base64"), sha256: sha256(brandLight) },
          { path: "brand.css", content_base64: brandCss.toString("base64"), sha256: sha256(brandCss) },
        ],
      },
    });
  }
  if (req.method === "POST" && url.pathname === "/v1/voice/narrate") {
    const body = JSON.parse(await readBody(req));
    assert.equal(body.voice, "sarah");
    assert(body.text.includes("Cloud narration"));
    return jsonReply(200, {
      audio_base64: sampleWav.toString("base64"),
      voice: body.voice,
      words: [
        { word: "Cloud", start: 0.05, end: 0.35 },
        { word: "narration", start: 0.38, end: 0.85 },
      ],
    });
  }
  if (req.method === "POST" && url.pathname === "/v1/storyboards") {
    const body = JSON.parse(await readBody(req));
    const id = "sb_acme_01";
    storedStoryboards.set(id, body);
    return jsonReply(201, {
      id,
      url: `${baseUrl}/acme-corp/storyboards/${id}`,
      pull_url: `${baseUrl}/v1/storyboards/${id}/pull`,
    });
  }
  if (req.method === "GET" && url.pathname.startsWith("/v1/storyboards/") && url.pathname.endsWith("/pull")) {
    const id = url.pathname.split("/")[3];
    const stored = storedStoryboards.get(id);
    if (!stored) return jsonReply(404, { error: "Not found" });
    // Simulate a reviewer excluding the 2nd screen on the cloud infinite canvas
    return jsonReply(200, {
      selectedIds: [stored.captures[0].id],
      screens: stored.captures.map((cap) => ({
        id: cap.id,
        title: stored.manifest.screens.find((s) => s.id === cap.id)?.title || cap.id,
        flow: stored.manifest.screens.find((s) => s.id === cap.id)?.flow || "",
        file: cap.filename,
        content_base64: cap.content_base64,
        sha256: cap.sha256,
        anchors: cap.anchors,
      })),
    });
  }
  if (req.method === "POST" && url.pathname === "/v1/renders") {
    const body = JSON.parse(await readBody(req));
    const id = `job_${renderJobs.size + 1}`;
    renderJobs.set(id, { ...body, polls: 0 });
    return jsonReply(202, { id, poll_interval: 0.05 });
  }
  if (req.method === "GET" && url.pathname.startsWith("/v1/renders/")) {
    const id = url.pathname.split("/")[3];
    const job = renderJobs.get(id);
    if (!job) return jsonReply(404, { error: "Not found" });
    job.polls += 1;
    if (job.polls < 2) return jsonReply(200, { status: "running" });
    const mp4 = job.resolution === "landscape-4k" ? sampleMp44k : sampleMp4;
    return jsonReply(200, {
      status: "completed",
      video_base64: mp4.toString("base64"),
      sha256: sha256(mp4),
      review_url: `${baseUrl}/acme-corp/reviews/${id}`,
      audit: { ok: true },
    });
  }
  return jsonReply(404, { error: `Unknown route ${req.method} ${url.pathname}` });
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

const env = {
  ...process.env,
  XDG_CONFIG_HOME: path.join(home, "config"),
  CLEANTAKE_PROJECTS: path.join(home, "projects"),
  CLEAN_VIDEO_URL: "http://127.0.0.1:9",
  DO_NOT_TRACK: "1",
};
delete env.ELEVENLABS_API_KEY;
delete env.ELEVENLABS_BASE_URL;
delete env.CLEANTAKE_TOKEN;
delete env.CLEANTAKE_API_URL;
delete env.CLEANTAKE_ORG;

const setupInitial = execFileSync("bash", [path.join(skill, "scripts/setup.sh")], { encoding: "utf8", env });
const python = setupInitial.match(/^PY=(.+)$/m)[1];
assert.match(setupInitial, /^CLOUD_ORG=$/m, "logged-out setup must print empty CLOUD_ORG");

const repoDir = path.join(home, "subject-repo");
await mkdir(repoDir, { recursive: true });
const project = path.join(env.CLEANTAKE_PROJECTS, "subject-repo/cloud-demo");

async function cleantake(...args) {
  try {
    const { stdout } = await execFileAsync(python, [path.join(skill, "scripts/video_project.py"), ...args], { cwd: repoDir, env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
    return stdout;
  } catch (err) {
    assert.fail(`${args.join(" ")} failed:\n${err.stdout || ""}\n${err.stderr || err.message}`);
  }
}

try {
  // 1. Device-flow login + automatic org brand kit sync
  const loginOut = await cleantake("cloud", "login", "--api-url", baseUrl, "--no-open");
  assert.match(loginOut, /ACME-4242/);
  assert(!loginOut.includes(SECRET_TOKEN), "login output must never print bearer token");
  const credMode = (await stat(path.join(env.XDG_CONFIG_HOME, "cleantake/credentials.json"))).mode & 0o777;
  assert.equal(credMode, 0o600, "credentials.json must have 0600 permissions");
  assert(existsSync(path.join(env.CLEANTAKE_PROJECTS, "_org/templates/acme/look-light.json")), "org brand kit must sync locally");

  // 2. setup.sh & cloud status reflect logged-in org without leaking token
  const setupLoggedIn = execFileSync("bash", [path.join(skill, "scripts/setup.sh")], { encoding: "utf8", env });
  assert.match(setupLoggedIn, /^CLOUD_ORG=acme-corp$/m);
  assert.match(setupLoggedIn, new RegExp(`^CLOUD_URL=${baseUrl}$`, "m"));
  const statusOut = await cleantake("cloud", "status");
  assert(!statusOut.includes(SECRET_TOKEN), "cloud status must never leak bearer token");
  assert.equal(JSON.parse(statusOut).org, "acme-corp");

  // 3. init inherits synced org brand automatically
  await cleantake("init", project, "--brief", "Cloud provider test", "--mode", "lucky");
  const projJson = JSON.parse(await readFile(path.join(project, "project.json"), "utf8"));
  assert.equal(projJson.cloud_org, "acme-corp");
  assert.equal(projJson.brand.name, "acme-light");

  // 4. Managed voice proxy (auto-routed to Cloud with NO ELEVENLABS_API_KEY)
  const linesFile = path.join(project, "media/narration/beat.txt");
  const wavOut = path.join(project, "media/narration/beat.wav");
  const wordsOut = path.join(project, "media/narration/beat.words.json");
  await writeFile(linesFile, "Cloud narration works with zero local keys.\n");
  await cleantake("narrate", linesFile, "--out", wavOut, "--words", wordsOut);
  assert(existsSync(wavOut) && (await readFile(wavOut)).length === sampleWav.length);
  assert.equal(JSON.parse(await readFile(wordsOut, "utf8")).words.length, 2);

  // 5. Cloud storyboard push & pull (preserving anchors and reviewer selection)
  await writeFile(path.join(project, "storyboard/screens.json"), JSON.stringify({
    app: "Acme",
    platform: "Web",
    device: { kind: "mac", width: 1280, height: 720, cornerRadius: 14 },
    screens: [
      { id: "01-home", title: "1. Home", flow: "Landing", components: ["Hero"] },
      { id: "02-dropped", title: "2. Dropped", flow: "Excluded by reviewer", components: ["Settings"] },
    ],
  }, null, 2));
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=#222222:s=320x180:d=1", "-frames:v", "1", path.join(project, "storyboard/captures/01-home.png")]);
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=#333333:s=320x180:d=1", "-frames:v", "1", path.join(project, "storyboard/captures/02-dropped.png")]);
  await writeFile(path.join(project, "storyboard/captures/01-home.anchors.json"), JSON.stringify({
    hero: { x: 0.1, y: 0.2, w: 0.8, h: 0.3, radius: 12 },
  }));

  const pushOut = await cleantake("storyboard", "push", path.join(project, "storyboard"), "--no-figcraft", "--cloud");
  assert.match(pushOut, /cloud_storyboard: http:\/\/127\.0\.0\.1:\d+\/acme-corp\/storyboards\/sb_acme_01/);
  assert(existsSync(path.join(project, "storyboard/cloud.json")));

  await cleantake("storyboard", "pull", path.join(project, "storyboard/cloud.json"), "--out", path.join(project, "assets/screens"));
  const pulledSb = JSON.parse(await readFile(path.join(project, "assets/screens/storyboard.json"), "utf8"));
  assert.deepEqual(pulledSb.selectedIds, ["01-home"]);
  assert.equal(pulledSb.screens.length, 1);
  assert.equal(pulledSb.screens[0].anchors.hero.radius, 12);
  assert(existsSync(path.join(project, "assets/screens/01-home.png")));
  assert(!existsSync(path.join(project, "assets/screens/02-dropped.png")));

  // 6. Cloud draft render, thumbnail packaging, decision, and 4K cloud final render
  await writeFile(path.join(project, "edit/shot-plan.json"), JSON.stringify({
    size: [1920, 1080],
    fps: 30,
    scenes: [{ id: "opening", src: "scenes/opening.html", motion: "scenes/opening-motion.js", duration: 30, poses: { title: 0 }, props: { totalFrames: 30 } }],
    audio: [],
  }, null, 2));
  const concepts = path.join(home, "concepts.json");
  await writeFile(concepts, JSON.stringify({
    a: {
      title: "Cloud proof",
      approach: "Cloud render integration check.",
      honest_read: "1-second synthetic test.",
      casting: {},
      shots: ["Title"],
      cta: { kind: "try", line: "Try Acme", target: "https://acme.dev", evidence: "org config" },
    },
  }));
  const batch = (await cleantake("seal", project, "--request", "cloud render test", "--concepts", concepts)).trim();
  const renderOut = await cleantake("render", project, "--batch", batch, "--cloud");
  assert.match(renderOut, /cloud_review: http:\/\/127\.0\.0\.1:\d+\/acme-corp\/reviews\/job_1/);

  const coverDir = path.join(project, "thumbnails/a");
  await mkdir(coverDir, { recursive: true });
  await writeFile(path.join(coverDir, "index.html"), '<!doctype html><html><head><style>html,body{margin:0;width:1920px;height:1080px;display:grid;place-items:center;background:#191918;color:#fff;font:600 96px sans-serif}</style></head><body><div>Cloud Proof</div></body></html>');
  await cleantake("thumbnail", project, "--batch", batch, "--candidate", "a", "--reason", "cover proof", "--at", "0.5");
  await cleantake("decide", project, "--stage", "draft", "--kind", "select", "--batch", batch, "--candidate", "a", "--actor-kind", "test", "--reviewer", "ci", "--reason", "cloud render approved");

  const finalOut = await cleantake("final", project, "--resolution", "landscape-4k", "--cloud");
  assert.match(finalOut, /cloud_review: http:\/\/127\.0\.0\.1:\d+\/acme-corp\/reviews\/job_2/);
  const [finalMp4, finalJpg] = finalOut.trim().split("\n");
  assert(existsSync(finalMp4) && existsSync(finalJpg));

  // 7. Logout clears credentials and revokes session
  await cleantake("cloud", "logout");
  assert.equal(logoutCalled, true);
  assert(!existsSync(path.join(env.XDG_CONFIG_HOME, "cleantake/credentials.json")));
  assert.equal(JSON.parse(await cleantake("cloud", "status")).logged_in, false);

  console.log("PASS CleanTake Cloud Phase 1 provider hooks (device auth, org brand sync, voice proxy, cloud storyboard push/pull with anchors, cloud draft & 4K render, logout)");
} finally {
  server.close();
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
