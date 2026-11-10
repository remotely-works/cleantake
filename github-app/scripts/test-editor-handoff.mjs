import assert from "node:assert/strict";
import { createHash, generateKeyPairSync } from "node:crypto";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { connectEditor } from "../lib/editor.mjs";
import { editorLink, validEditorLink } from "../editor-link.mjs";
import { VideoJobs } from "../src/jobs.mjs";
import { videoAPI } from "../src/video-api.mjs";
import { requestProfile } from "../src/video-request.mjs";
import { videoComment } from "../src/github.mjs";
import { atomic, registry, listProjects, projectsRoot, getProject, checkpoints, meta, json } from "../../clean_video_editor/lib/editor/storage.mjs";

await mkdir(projectsRoot, { recursive: true });
const directory = await mkdtemp(join(projectsRoot, "pr-handoff-"));
let connected;
try {
  const source = '<!doctype html><html><body><div id="film" data-composition-id="film" data-width="1920" data-height="1080" data-duration="60" data-no-timeline>PR handoff</div></body></html>';
  await writeFile(join(directory, "index.html"), source);
  await mkdir(join(directory, "history/batches/test"), { recursive: true });
  await writeFile(join(directory, "history/batches/test/batch.json"), JSON.stringify({ source_files: { "index.html": createHash("sha256").update(source).digest("hex") } }));
  await writeFile(join(directory, "video.mp4"), "retained packaged render");
  const receipt = { project: directory, video: join(directory, "video.mp4"), batch: "test", number: 42, title: "Typed layers" };
  connected = await connectEditor(receipt);
  assert(validEditorLink(connected.editorUrl, connected.editorProjectId));
  const project = await getProject(connected.editorProjectId);
  const output = await json(meta(project, "export.json"));
  assert.equal(await readFile(output.file, "utf8"), "retained packaged render");
  const before = await checkpoints(project);
  await writeFile(join(directory, "index.html"), source.replace("PR handoff", "Human refinement"));
  const retry = await connectEditor(receipt);
  assert.equal(retry.editorUrl, connected.editorUrl);
  assert.equal((await checkpoints(project)).length, before.length);
  assert((await readFile(join(directory, "index.html"), "utf8")).includes("Human refinement"));
  assert.equal((await json(meta(project, "export.json"))).checkpointId, output.checkpointId);
  assert(!validEditorLink("javascript:alert(1)", connected.editorProjectId));
  assert(!validEditorLink(`http://example.com/projects/${connected.editorProjectId}`, connected.editorProjectId));
  assert(!validEditorLink(`${connected.editorUrl}?redirect=evil`, connected.editorProjectId));

  for (const duration of [30, 60]) {
  const database = new DatabaseSync(":memory:");
  const context = { storage: { sql: { exec(query, ...bindings) { const statement = database.prepare(query); const rows = statement.columns().length ? statement.all(...bindings) : (statement.run(...bindings), []); return { toArray: () => rows }; } } }, blockConcurrencyWhile: (operation) => operation() };
  const jobs = new VideoJobs(context);
  const env = { VIDEO_JOBS: { idFromName: () => "jan", get: () => jobs }, RUNNER_TOKEN: "test-runner", SUPABASE_ORIGIN: "https://storage.example", STORAGE_BUCKET: "videos", GITHUB_APP_ID: "1", GITHUB_APP_PRIVATE_KEY: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ format: "pem", type: "pkcs8" }) };
  const job = { id: "a".repeat(64), repository: "remotely-works/cleantake", repositoryId: 1, number: 42, installationId: 2, title: "Typed layers", profile: requestProfile({ duration, theme: "dark" }), headSha: "b".repeat(40), status: "running", leaseId: "lease", notificationId: "notice", createdAt: Date.now() };
  jobs.save(job);
  const result = { videoUrl: `https://storage.example/storage/v1/object/sign/videos/remotely-works-cleantake/pr-42/${job.headSha}/${"c".repeat(64)}.mp4?token=video`, thumbnailUrl: `https://storage.example/storage/v1/object/sign/videos/remotely-works-cleantake/pr-42/${job.headSha}/${"d".repeat(64)}.jpg?token=thumbnail`, videoSha256: "c".repeat(64), thumbnailSha256: "d".repeat(64), expiresAt: Date.now() + 604800000, duration, width: 1920, height: 1080, editorProjectId: connected.editorProjectId, editorUrl: connected.editorUrl };
  const posted = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    assert.equal(options.headers["User-Agent"], "OpenAI File Downloader, XaiImageApiFetch/1.0");
    if (url.endsWith("/access_tokens")) return Response.json({ token: "test-installation" });
    if (url.endsWith("/pulls/42")) return Response.json({ head: { sha: job.headSha }, state: "open", node_id: "pr-node" });
    if (url.includes("/comments?") || url.includes("/comments/") && options.method === "GET") return Response.json([]);
    if (url.endsWith("/comments")) { posted.push(JSON.parse(options.body).body); return Response.json({ html_url: "https://github.com/remotely-works/cleantake/pull/42#issuecomment-1" }); }
    if (url.endsWith("/graphql")) return Response.json({ data: JSON.parse(options.body).query.startsWith("query") ? { node: { reactionGroups: [] } } : {} });
    throw new Error(`Unexpected request: ${url}`);
  };
  try {
    const request = (value) => new Request(`https://worker.example/api/jobs/${job.id}/complete`, { method: "POST", headers: { Authorization: "Bearer test-runner", "Content-Type": "application/json" }, body: JSON.stringify({ leaseId: "lease", result: value }) });
    const invalid = await videoAPI(request({ ...result, editorUrl: "javascript:alert(1)" }), env, { waitUntil() {} });
    assert.equal(invalid.status, 400);
    assert.equal(posted.length, 0);
    const wrongDuration = await videoAPI(request({ ...result, duration: duration === 30 ? 60 : 30 }), env, { waitUntil() {} });
    assert.equal(wrongDuration.status, 400);
    assert.equal(posted.length, 0);
    const response = await videoAPI(request(result), env, { waitUntil() {} });
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(posted.length, 1);
    assert(posted[0].includes(`[Open in clean_video](${connected.editorUrl})`));
    assert(posted[0].includes(`Watch the ${duration}-second video`));
    assert(posted[0].includes(`${job.profile.narrator} narration · dark theme`));
    const ready = jobs.get(job.id);
    assert.equal(ready.result.editorUrl, connected.editorUrl);
    assert.equal(ready.published, true);
    const page = await videoAPI(new Request(`https://worker.example/watch/${job.id}?token=${ready.watchToken}`), env, { waitUntil() {} });
    assert((await page.text()).includes(`href="${connected.editorUrl}"`));
    assert(!videoComment({ ...ready, result: { ...result, editorUrl: undefined } }).includes("Open in clean_video"));
  } finally { globalThis.fetch = originalFetch; database.close(); }
  }
  console.log("PASS 30/60-second editable PR handoff, retained render, retry without overwriting human edits, safe local URLs, Worker completion, PR comment and watch-page editor links");
} finally {
  await rm(directory, { recursive: true, force: true });
  if (connected) await atomic(join(registry, "projects.json"), (await listProjects()).filter((project) => project.id !== connected.editorProjectId));
}
