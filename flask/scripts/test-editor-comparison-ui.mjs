import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { compareVersions } from "../lib/editor/comparisons.mjs";
import { acquire, release, atomic, listProjects, registry, uid, checkpoint } from "../lib/editor/storage.mjs";
const project = await createProject("Compare two cuts");
const lock = { id: uid(), status: "working", pid: process.pid };
await acquire(project, lock);
try {
  const source = path.join(project.directory, "index.html");
  await writeFile(source, (await readFile(source, "utf8")).replace("Compare two cuts", "Every cut, together."));
  await checkpoint(project, "Refined title");
} finally { await release(project, { ...lock, status: "completed" }); }
const baseline = await state(project);
const old = `v${baseline.checkpoints.length - 1}`;
const latest = `v${baseline.checkpoints.length}`;
await compareVersions(project, {});
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1512, height: 980 }, userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0" });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  await page.goto(`http://127.0.0.1:5292/projects/${project.id}`);
  const main = page.frameLocator('iframe[title="Live video preview"]');
  await main.locator("#main-title").waitFor();
  const originalSrc = await page.locator('iframe[title="Live video preview"]').getAttribute("src");
  const compare = page.getByRole("region", { name: "Version comparison", exact: true });
  await compare.waitFor();
  await page.frameLocator(`iframe[title="Compare ${old}"]`).locator("#main-title").waitFor();
  await page.frameLocator(`iframe[title="Compare ${latest}"]`).locator("#main-title").waitFor({ state: "attached" });
  await compare.getByLabel("Comparison playhead").fill("4");
  await compare.getByRole("button", { name: latest, exact: true }).click();
  await compare.getByRole("button", { name: "Play comparison", exact: true }).click();
  await page.waitForFunction(() => Number(document.querySelector('[aria-label="Comparison playhead"]').value) > 4.2);
  await compare.getByRole("button", { name: "Pause comparison", exact: true }).click();
  assert.equal(await page.locator('iframe[title="Live video preview"]').getAttribute("src"), originalSrc);
  assert.equal(await main.locator("body").evaluate(() => window.__timelines.film.time()), 0);
  await page.screenshot({ path: "/tmp/flask-chat-comparison.png" });
  await compare.getByRole("button", { name: "Expand comparison fullscreen", exact: true }).click();
  await page.waitForFunction(() => document.fullscreenElement?.classList.contains("editor-comparison"));
  await page.screenshot({ path: "/tmp/flask-chat-comparison-fullscreen.png" });
  await page.getByRole("button", { name: "Exit comparison fullscreen", exact: true }).click();
  await page.waitForFunction(() => !document.fullscreenElement);
  assert.equal(await page.locator('iframe[title="Live video preview"]').getAttribute("src"), originalSrc);
  assert.equal(await main.locator("body").evaluate(() => window.__timelines.film.time()), 0);
  assert.deepEqual(errors, []);
  assert.equal((await state(project)).checkpoints.length, baseline.checkpoints.length);
  console.log("PASS independent A/B playback, scrubbing, fullscreen round trip, unchanged main-player source/time and no extra version");
} catch (error) {
  await page.screenshot({ path: "/tmp/flask-comparison-failure.png" });
  throw error;
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
