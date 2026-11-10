import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject } from "../lib/editor/api.mjs";
import { atomic, listProjects, registry } from "../lib/editor/storage.mjs";

const origin = "http://127.0.0.1:5292";
const agent = "OpenAI File Downloader, XaiImageApiFetch/1.0";
const project = await createProject("Playback toolbar test");
let passed = false;
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, userAgent: agent });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/projects/${project.id}`);
  await page.frameLocator('iframe[title="Live video preview"]').locator("#main-title").waitFor();
  const toolbar = page.getByRole("toolbar", { name: "Playback and timeline controls" });
  assert.equal(await toolbar.locator('input[type="range"]').count(), 1);
  assert.equal(await page.locator('.editor-timeline input[type="range"]').count(), 0);
  const time = async () => Number(await page.getByLabel("Current video time", { exact: true }).getAttribute("data-seconds"));
  assert(await page.getByRole("button", { name: "First frame", exact: true }).isDisabled());
  await page.getByRole("button", { name: "Last frame", exact: true }).click();
  assert(Math.abs(await time() - (16 - 1 / 30)) < 0.000001);
  assert(await page.getByRole("button", { name: "Next frame", exact: true }).isDisabled());
  await page.getByRole("button", { name: "Previous frame", exact: true }).click();
  assert(Math.abs(await time() - (16 - 2 / 30)) < 0.000001);
  await page.getByRole("button", { name: "First frame", exact: true }).click();
  await page.getByRole("button", { name: "Next frame", exact: true }).click();
  assert(Math.abs(await time() - 1 / 30) < 0.000001);
  await page.getByRole("button", { name: "Zoom in video", exact: true }).click();
  assert.equal(await page.getByLabel("Video zoom", { exact: true }).textContent(), "125%");
  await page.getByRole("button", { name: "Zoom out video", exact: true }).click();
  assert.equal(await page.getByLabel("Video zoom", { exact: true }).textContent(), "100%");
  await page.getByLabel("Timeline zoom", { exact: true }).fill("75");
  assert(await page.locator(".editor-timeline-scroll").evaluate((node) => node.scrollWidth > node.clientWidth));
  await page.getByLabel("Timeline zoom", { exact: true }).fill("25");
  assert.equal(await page.getByLabel("Timeline zoom", { exact: true }).inputValue(), "25");
  assert.equal(await page.getByRole("button", { name: "Cut at playhead", exact: true }).count(), 0);
  await page.screenshot({ path: "/tmp/cleantake-editor-playback.png" });
  assert.deepEqual(errors, []);
  passed = true;
  console.log("PASS consolidated toolbar, frame boundaries, preview zoom, timeline zoom");
} finally {
  await browser.close();
  if (passed) {
    await rm(project.directory, { recursive: true, force: true });
    await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
  } else {
    console.log(`Retained test project for inspection: ${project.directory}`);
  }
}
