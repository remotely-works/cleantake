import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, atomic, listProjects, registry, uid } from "../lib/editor/storage.mjs";
const project = await createProject("Subtitle controls");
const source = path.join(project.directory, "index.html");
const run = { id: uid(), status: "working", pid: process.pid };
await acquire(project, run);
try {
  const html = await readFile(source, "utf8");
  await writeFile(source, html.replace('</head>', '<style>#captions{position:absolute;inset:0;pointer-events:none}#captions p{position:absolute;bottom:18%;left:10%;width:80%;text-align:center;color:white;font-size:48px;background:transparent}</style></head>').replace('</main>', '<section id="captions" data-composition-id="captions" data-name="Narration subtitles" data-track-kind="captions" data-track-index="3" data-start="0" data-duration="16"><p id="caption-first" class="clip" data-name="Caption one" data-start="0" data-duration="8" data-track-index="4">Keep the words readable.</p><p id="caption-second" class="clip" data-name="Caption two" data-start="8" data-duration="8" data-track-index="4">Keep the timing intact.</p></section></main>'));
} finally { await release(project, { ...run, status: "completed" }); }
const initial = await state(project);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0" });
  page.setDefaultTimeout(30000);
  const errors = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:5292/projects/${project.id}`);
  const frame = page.frameLocator('iframe[title="Live video preview"]');
  await frame.locator("#main-title").waitFor();
  await page.getByRole("button", { name: "Subtitles", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Subtitles", exact: true });
  assert.equal(initial.preview.subtitles.length, 1);
  assert(!initial.preview.scenes.some((scene) => scene.id === "captions"));
  const toggle = panel.getByRole("checkbox", { name: "Show subtitles", exact: true });
  assert(await toggle.isChecked());
  await toggle.uncheck();
  await page.waitForFunction(() => document.querySelector('iframe[title="Live video preview"]')?.contentDocument?.querySelector('#captions')?.hasAttribute('data-hidden'));
  await frame.locator("#captions").waitFor({ state: "hidden" });
  assert.equal(await frame.locator("#subtitle").textContent(), "Select something. Tell CleanTake what to change.");
  await page.reload();
  await page.getByRole("button", { name: "Subtitles", exact: true }).click();
  assert.equal(await toggle.isChecked(), false);
  await toggle.check();
  await page.waitForFunction(() => {
    const node = document.querySelector('iframe[title="Live video preview"]')?.contentDocument?.querySelector('#captions');
    return node && !node.hasAttribute('data-hidden') && getComputedStyle(node).visibility !== 'hidden';
  });
  await page.screenshot({ path: "/tmp/flask-subtitles-panel.png" });
  await panel.getByRole("button", { name: "Boxed subtitles", exact: true }).click();
  await page.locator(".editor-busy").waitFor();
  await page.waitForFunction(() => !document.querySelector(".editor-busy"), null, { timeout: 240000 });
  const result = await state(project);
  assert.equal(result.run.status, "completed", result.run.error);
  assert.equal(result.preview.subtitles[0].style, "boxed");
  for (const id of ["caption-first", "caption-second"]) {
    const before = initial.preview.elements.find((item) => item.sourceId === id), after = result.preview.elements.find((item) => item.sourceId === id);
    assert.equal(after.text, before.text);
    assert.equal(after.start, before.start);
    assert.equal(after.duration, before.duration);
  }
  assert.equal(result.preview.elements.find((item) => item.name === "Subtitle").text, "Select something. Tell CleanTake what to change.");
  assert.equal(result.preview.duration, 16);
  await page.getByRole("button", { name: "Subtitles", exact: true }).click();
  assert.equal(await panel.getByRole("button", { name: "Boxed subtitles", exact: true }).getAttribute("aria-pressed"), "true");
  await page.screenshot({ path: "/tmp/flask-subtitles-boxed.png" });
  assert.deepEqual(errors, []);
  console.log("PASS canonical caption-track detection, source-backed visibility, reload persistence, real style edit, preserved captions/timing and untouched decorative subtitle");
} finally { await browser.close(); await rm(project.directory, { recursive: true, force: true }); await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id)); }
