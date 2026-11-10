import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { chromium } from "playwright-core";
import { api, createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, atomic, checkpoint, listProjects, registry, uid } from "../lib/editor/storage.mjs";
import { resolveReferences } from "../lib/editor/references.mjs";

const origin = "http://127.0.0.1:5292";
const userAgent = "OpenAI File Downloader, XaiImageApiFetch/1.0";
const project = await createProject("Typed layers");
const sourcePath = path.join(project.directory, "index.html");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const run = { id: uid(), status: "working", pid: process.pid };
  await acquire(project, run);
  try {
    await writeFile(path.join(project.directory, "assets/picture.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="blue"/></svg>');
    assert.equal(spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=240:duration=16", path.join(project.directory, "assets/voice.wav")]).status, 0);
    assert.equal(spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=blue:s=64x64:d=16:r=10", "-c:v", "libx264", "-pix_fmt", "yuv420p", path.join(project.directory, "assets/clip.mp4")]).status, 0);
    const additions = '<img id="picture" data-name="Picture" src="assets/picture.svg" data-start="0" data-duration="8" data-track-index="2"><audio id="sound" data-name="Sound" src="assets/voice.wav" data-start="0" data-duration="8" data-track-index="3"></audio><video muted id="footage" data-name="Footage" src="assets/clip.mp4" data-start="0" data-duration="8" data-track-index="4"></video><div id="captions" data-name="Speech captions" data-track-kind="captions" data-start="0" data-duration="16" data-track-index="5"><span id="spoken" data-name="Spoken words" data-start="0" data-duration="8" data-track-index="6">Spoken words</span></div><div id="focus" data-name="Focus" data-start="0" data-duration="8" data-track-index="7"></div><div id="shape" data-name="Background shape" data-start="0" data-duration="8" data-track-index="8"></div><img id="picture-two" data-name="Other picture" src="assets/picture.svg" data-start="0" data-duration="8" data-track-index="9">';
    await writeFile(sourcePath, (await readFile(sourcePath, "utf8")).replace("</main>", `${additions}</main>`));
    await checkpoint(project, "Typed content", run.id);
  } finally { await release(project, { ...run, status: "completed" }); }
  const before = await state(project);
  assert.equal(before.preview.error, null);
  const original = await readFile(sourcePath, "utf8");
  const content = Object.fromEntries(before.preview.elements.map((item) => [item.sourceId, item]));
  const cases = { text: content["main-title"], image: content.picture, audio: content.sound, video: content.footage, subtitles: content.spoken, effect: content.focus, graphic: content.shape };
  for (const [type, element] of Object.entries(cases)) {
    assert(element, `Missing ${type}: ${JSON.stringify(before.preview)}`);
    assert.equal(element.layerType, type);
  }
  assert.equal(content.subtitle.layerType, "text");
  assert.equal(content.captions.layerType, "subtitles");
  const reference = (await resolveReferences(project, [{ kind: "layer", id: content.spoken.id }]))[0];
  assert.equal(reference.element.layerType, "subtitles");
  const edit = async (element, target, layerType) => {
    const response = await api(new Request(`${origin}/api/editor/projects/${project.id}/timeline`, {
      method: "POST", headers: { "Content-Type": "application/json", "User-Agent": userAgent },
      body: JSON.stringify({ id: element.id, revision: before.preview.revision, start: element.start, duration: element.duration, track: target.track, layerType }),
    }));
    return { status: response.status, body: await response.json() };
  };
  for (const [type, element] of Object.entries(cases)) {
    for (const [targetType, target] of Object.entries(cases)) {
      if (type === targetType) continue;
      const response = await edit(element, target, targetType);
      assert.equal(response.status, 400, `${type} → ${targetType}: ${JSON.stringify(response.body)}`);
    }
  }
  assert.equal((await edit(content.picture, content.sound)).status, 400);
  assert.equal((await edit(content.sound, content["main-title"])).status, 400);
  assert.equal(await readFile(sourcePath, "utf8"), original);
  assert.equal((await state(project)).checkpoints.length, before.checkpoints.length);
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 }, userAgent });
  const errors = [];
  const edits = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (request.url().endsWith("/timeline") && request.method() === "POST") edits.push(request.postDataJSON()); });
  await page.goto(`${origin}/projects/${project.id}`);
  await page.frameLocator('iframe[title="Live video preview"]').locator("#main-title").waitFor();
  for (const [type, element] of Object.entries(cases)) {
    const clip = page.getByRole("button", { name: `Select ${element.name}`, exact: true });
    assert.equal(await clip.locator("xpath=..").getAttribute("data-layer-type"), type);
  }
  assert.equal(await page.locator('[data-drop-track="2"][data-layer-type="text"]').count(), 1);
  assert.equal(await page.locator('[data-drop-track="2"][data-layer-type="image"]').count(), 1);
  async function dragTo(clip, target, reject = false) {
    await clip.scrollIntoViewIfNeeded();
    const box = await clip.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await target.scrollIntoViewIfNeeded();
    const destination = await target.boundingBox();
    await page.mouse.move(destination.x + 60, destination.y + destination.height / 2, { steps: 8 });
    if (reject) assert.equal(await target.getAttribute("data-drop-rejected"), "true");
    await page.mouse.up();
  }
  const picture = page.getByRole("button", { name: "Select Picture", exact: true });
  await dragTo(picture, page.locator('[data-drop-track="3"][data-layer-type="audio"]'), true);
  assert.equal(edits.length, 0);
  await page.getByRole("status").filter({ hasText: "Move this clip to a matching layer" }).waitFor();
  await dragTo(picture, page.locator('[data-drop-track="2"][data-layer-type="text"]'), true);
  assert.equal(edits.length, 0);
  const speech = page.getByRole("button", { name: "Select Spoken words", exact: true });
  await dragTo(speech, page.locator('[data-drop-track="1"][data-layer-type="text"]'), true);
  assert.equal(edits.length, 0);
  assert.equal(await readFile(sourcePath, "utf8"), original);
  await picture.scrollIntoViewIfNeeded();
  await picture.focus();
  const keyboardMove = page.waitForResponse((response) => response.url().endsWith("/timeline") && response.request().method() === "POST");
  await picture.press("ArrowDown");
  assert.equal((await keyboardMove).status(), 200);
  await page.locator('.editor-timeline[aria-busy="false"]').waitFor();
  assert.equal(edits.at(-1).track, 9);
  assert.equal(edits.at(-1).layerType, "image");
  const count = edits.length;
  await picture.press("ArrowDown");
  assert.equal(edits.length, count);
  assert.equal(await page.locator(".editor-new-track").count(), 0);
  await dragTo(picture, page.locator(".editor-layer-request"));
  assert.equal(edits.length, count);
  await page.getByRole("button", { name: "Ask Clippy for a new layer", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Message Clippy", exact: true });
  await input.waitFor();
  assert.equal(await input.inputValue(), "Add a new layer for ");
  assert(await input.evaluate((element) => document.activeElement === element));
  await page.reload();
  await picture.waitFor();
  assert.equal(await picture.locator("xpath=..").getAttribute("data-layer-type"), "image");
  assert.equal(await picture.locator("xpath=..").getAttribute("data-drop-track"), "9");
  assert.deepEqual(errors, []);
  console.log("PASS seven source-derived layer types, caption ancestry, typed agent context, 42 incompatible API moves, no-type bypass protection, legacy mixed-track separation, rejected drops, compatible keyboard moves, blocked new-layer drops/keyboard moves, focused Clippy handoff and reload persistence");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
