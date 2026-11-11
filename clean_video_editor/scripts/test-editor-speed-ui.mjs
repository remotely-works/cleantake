import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject } from "../lib/editor/api.mjs";
import { acquire, atomic, checkpoint, listProjects, registry, release, uid } from "../lib/editor/storage.mjs";
import { origin } from "./ui-test.mjs";

const project = await createProject("Playback speed test");
const run = { id: uid(), status: "working", pid: process.pid };
await acquire(project, run);
try { await checkpoint(project, "Second cut", run.id); } finally { await release(project, { ...run, status: "completed" }); }
const sourcePath = path.join(project.directory, "index.html");
const source = await readFile(sourcePath, "utf8");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 },  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/projects/${project.id}`);
  const preview = page.frameLocator('iframe[title="Live video preview"]');
  await preview.locator("#main-title").waitFor();
  const speed = page.getByLabel("Playback speed", { exact: true });
  assert.equal(await speed.textContent(), "1×");
  const play = page.getByRole("button", { name: "Play", exact: true });
  const toolbar = await page.getByRole("toolbar", { name: "Playback and timeline controls" }).boundingBox();
  const playBox = await play.boundingBox();
  assert(Math.abs(playBox.x + playBox.width / 2 - toolbar.x - toolbar.width / 2) < 2);
  const zoomBox = await page.getByRole("button", { name: "Zoom in video", exact: true }).boundingBox();
  assert(zoomBox.x < playBox.x);
  const speedBox = await speed.boundingBox();
  const timelineBox = await page.getByLabel("Timeline zoom", { exact: true }).boundingBox();
  assert(speedBox.x > timelineBox.x + timelineBox.width && speedBox.x - timelineBox.x - timelineBox.width < 15);
  const rail = page.getByRole("navigation", { name: "Editor panels" });
  const railLabels = await rail.getByRole("button").evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));
  assert.deepEqual(railLabels.slice(0, 7), ["Brief & choices", "Version history", "Clippy", "Feedback (0)", "Subtitles", "Assets", "Share"]);
  assert.equal(await page.locator(".app-navigation-actions").getByRole("button", { name: "Version history" }).count(), 0);
  assert.equal(await page.getByRole("toolbar").getByRole("button", { name: "Cut at playhead" }).count(), 0);
  await rail.getByRole("button", { name: "Version history", exact: true }).click();
  await page.getByRole("heading", { name: "Versions", exact: true }).waitFor();
  const historyPanel = page.getByRole("complementary", { name: "Version history", exact: true });
  assert(await historyPanel.isVisible());
  assert.equal(await page.locator(".editor-modal-backdrop").count(), 0);
  assert.equal(await page.locator(".editor-left:visible, .editor-right:visible").count(), 1);
  const restored = page.waitForResponse((response) => response.url().endsWith("/restore") && response.request().method() === "POST");
  await historyPanel.getByLabel("Version 1 options", { exact: true }).click();
  await historyPanel.getByRole("menuitem", { name: "Restore", exact: true }).click();
  assert.equal((await restored).status(), 200);
  assert(await historyPanel.isVisible());
  await rail.getByRole("button", { name: "Version history", exact: true }).click();
  assert.equal(await page.locator(".editor-left:visible, .editor-right:visible").count(), 0);
  await rail.getByRole("button", { name: "Clippy", exact: true }).click();
  assert.equal(await rail.getByRole("button", { name: "Cut at playhead", exact: true }).count(), 0);
  const sample = () => page.getByLabel("Current video time", { exact: true }).evaluate((node) => ({ time: Number(node.dataset.seconds), wall: performance.now() }));
  const checkRate = async (rate) => {
    await play.click();
    await page.waitForFunction(() => Number(document.querySelector('[aria-label="Current video time"]').dataset.seconds) > 0.05);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "First frame", exact: true }).click();
    await play.click();
    await page.waitForFunction(() => Number(document.querySelector('[aria-label="Current video time"]').dataset.seconds) > 0.02);
    const start = await sample();
    await page.waitForTimeout(900);
    const end = await sample();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const observed = (end.time - start.time) / ((end.wall - start.wall) / 1000);
    assert(Math.abs(observed - rate) < rate * 0.35, `Expected ${rate}×, observed ${observed}×`);
  };
  for (const rate of [1.25, 1.5, 2, 4]) {
    await speed.click();
    assert.equal(await speed.textContent(), `${rate}×`);
    await checkRate(rate);
  }
  await preview.locator("body").evaluate(() => location.reload());
  await preview.locator("#main-title").waitFor();
  await checkRate(4);
  assert.equal(await speed.textContent(), "4×");
  await speed.click();
  assert.equal(await speed.textContent(), "1×");
  await checkRate(1);
  assert.equal(await readFile(sourcePath, "utf8"), source);
  await page.screenshot({ path: "/tmp/cleantake-editor-speed.png" });
  assert.deepEqual(errors, []);
  console.log("PASS side-rail history, centered transport, left video zoom, playback speed cycle 1× → 1.25× → 1.5× → 2× → 4× → 1×, iframe reload, unchanged source");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
