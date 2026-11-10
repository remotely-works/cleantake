import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, atomic, checkpoint, json, listProjects, meta, registry, uid } from "../lib/editor/storage.mjs";

const project = await createProject("Export menu test");
const source = path.join(project.directory, "index.html");
const browser = await chromium.launch({ channel: "chrome", headless: true });
async function writeSource(html) {
  const run = { id: uid(), status: "working", pid: process.pid };
  await acquire(project, run);
  try {
    const audio = path.join(project.directory, "assets/tone.wav");
    if (!existsSync(audio)) execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", audio]);
    await atomic(source, html);
    await checkpoint(project, "Export fixture", run.id);
  }
  finally { await release(project, { ...run, status: "completed" }); }
}
try {
  const html = '<!doctype html><html><head><meta charset="utf-8"><script src="assets/gsap.min.js"></script><style>body{margin:0}#film{position:relative;width:1920px;height:1080px;background:#161616;color:#fff;font-family:Arial}h1{position:absolute;left:200px;top:300px;font-size:80px}</style></head><body><main id="film" data-composition-id="film" data-width="1920" data-height="1080" data-duration="1"><h1 id="title" class="clip" data-start="0" data-duration="1" data-track-index="0">Ready to share</h1><audio id="tone" class="clip" src="assets/tone.wav" data-start="0" data-duration="1" data-track-index="1"></audio></main><script>window.__timelines={film:gsap.timeline({paused:true}).to({},{duration:1})};</script></body></html>';
  await writeSource(html);
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0" });
  page.setDefaultTimeout(30000);
  const errors = [], requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (request.method() === "POST") requests.push(request.url()); });
  await page.route(`**/api/editor/projects/${project.id}/clipboard`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"copied":true}' }));
  await page.goto(`http://127.0.0.1:5292/projects/${project.id}`);
  await page.frameLocator('iframe[title="Live video preview"]').locator("#title").waitFor();
  const rail = page.getByRole("complementary", { name: "App navigation", exact: true });
  assert.equal(await rail.getByRole("link", { name: "Download", exact: true }).count(), 0);
  assert.equal(await rail.getByRole("button", { name: "Copy video", exact: true }).count(), 0);
  await rail.getByRole("button", { name: "Export", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "Export video", exact: true });
  await menu.getByText("Rendering MP4…", { exact: true }).waitFor();
  assert.equal(await menu.getByRole("link", { name: "Download MP4", exact: true }).count(), 0);
  await menu.getByText("MP4 ready", { exact: true }).waitFor({ timeout: 120000 });
  const finished = await state(project);
  assert.equal(finished.run.status, "completed", finished.run.error);
  assert.equal(finished.export.checkpointId, finished.current.id);
  const output = await json(meta(project, "export.json"));
  assert.equal(Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", output.file], { encoding: "utf8" }).trim()), 1);
  const pendingDownload = page.waitForEvent("download");
  await menu.getByRole("link", { name: "Download MP4", exact: true }).click();
  const download = await pendingDownload;
  assert.deepEqual(await readFile(await download.path()), await readFile(output.file));
  await rail.getByRole("button", { name: "Export", exact: true }).click();
  await menu.getByRole("button", { name: "Copy MP4", exact: true }).click();
  await menu.getByRole("button", { name: "Copied", exact: true }).waitFor();
  assert.equal(requests.filter((url) => url.endsWith("/export")).length, 1);
  assert.equal(requests.filter((url) => url.endsWith("/clipboard")).length, 1);
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  await writeSource(html.replace("Ready to share", "Updated video"));
  const stale = await fetch(`http://127.0.0.1:5292/api/editor/projects/${project.id}/download`, { headers: { "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" } });
  assert.equal(stale.status, 400);
  await page.frameLocator('iframe[title="Live video preview"]').locator("#title").filter({ hasText: "Updated video" }).waitFor();
  await rail.getByRole("button", { name: "Export", exact: true }).click();
  await menu.getByText("Rendering MP4…", { exact: true }).waitFor();
  await menu.getByText("MP4 ready", { exact: true }).waitFor({ timeout: 120000 });
  assert.equal(requests.filter((url) => url.endsWith("/export")).length, 2);
  const updated = await json(meta(project, "export.json"));
  assert.notDeepEqual(await readFile(updated.file), await readFile(output.file));
  assert.deepEqual(errors, []);
  await page.screenshot({ path: "/tmp/clean-video-export-menu.png" });
  console.log("PASS single export entry, real MP4 render, download bytes, copy action, cached reuse, Escape and fresh render after edits");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
