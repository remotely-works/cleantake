import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, checkpoint, atomic, listProjects, registry, uid } from "../lib/editor/storage.mjs";
import { origin } from "./ui-test.mjs";

const project = await createProject("Make the next cut together.");
const source = path.join(project.directory, "index.html");
const original = await readFile(source, "utf8");
const run = { id: uid(), status: "working", pid: process.pid };
await acquire(project, run);
let version;
const updated = original.replace(">Make the next cut together.<", ">Make every cut count.<")
  .replace('data-duration="16"', 'data-duration="14"')
  .replace('data-duration="8"', 'data-duration="6"')
  .replace('data-start="8"', 'data-start="6"')
  .replace('data-name="Main title" data-start="0" data-duration="8"', 'data-name="Main title" data-start="0" data-duration="6"')
  .replace('id="main-title"', 'style="color:#6753b5" id="main-title"')
  .replace(/<p id="subtitle"[\s\S]*?<\/p>/, '<p id="new-label" data-name="Closing note" data-start="0" data-duration="6" data-track-index="3">One shared workspace.</p>');
try {
  await writeFile(source, updated);
  version = await checkpoint(project, "Tightened opening", run.id);
} finally { await release(project, { ...run, status: "completed" }); }
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 },  });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/projects/${project.id}`);
  const frame = page.frameLocator('iframe[title="Live video preview"]');
  await frame.locator("#main-title").filter({ hasText: "Make every cut count." }).waitFor();
  await page.getByRole("button", { name: "Version history", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Version history", exact: true });
  const latest = panel.locator(`[data-version-id="${version.id}"]`);
  await latest.getByRole("button", { name: "Review changed: Opening / Main title", exact: true }).click();
  await page.getByRole("button", { name: "After · v2", exact: true }).waitFor();
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe[title="Live video preview"]');
    return frame.contentWindow.location.href === frame.src && frame.contentDocument.querySelector('[data-clean-video-review-highlight="true"]');
  });
  assert.equal(await page.locator('iframe[title="Before version"]').count(), 0);
  assert.equal(await page.getByRole("button", { name: "Select Main title", exact: true }).getAttribute("data-diff-status"), "modified");
  assert.equal(await page.getByRole("button", { name: "Select Closing note", exact: true }).getAttribute("data-diff-status"), "added");
  assert.equal(await frame.locator('[data-clean-video-review-highlight="true"]').evaluate((node) => getComputedStyle(node).borderTopColor), "rgb(230, 182, 91)");
  await page.waitForFunction(() => document.querySelector('[aria-label="Current video time"]')?.textContent?.startsWith("00:00.3"));
  assert.equal(await page.locator(".editor-feedback-overlay").count(), 0);
  await page.waitForFunction((id) => document.querySelector(`[data-version-id="${id}"] .editor-version-thumbnail img`)?.naturalWidth > 0, version.id);
  for (const name of ["Video", "Opening", "Closing"]) {
    const row = latest.getByRole("button", { name: `Review changed: ${name}`, exact: true });
    const title = await row.locator(".editor-change-name").boundingBox();
    const properties = await row.locator(".editor-change-properties").boundingBox();
    assert(Math.abs(title.y - properties.y) < 5, `${name} diff should fit on one line`);
  }
  assert.equal(await latest.locator('[data-property="text"] del').evaluate((node) => getComputedStyle(node).whiteSpace), "normal");
  await page.screenshot({ path: "/tmp/clean-video-source-diff-after.png" });
  await page.getByRole("button", { name: "Before · v1", exact: true }).click();
  await frame.locator("#main-title").filter({ hasText: "Make the next cut together." }).waitFor();
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe[title="Live video preview"]');
    return frame.contentWindow.location.href === frame.src && frame.contentDocument.querySelector('[data-clean-video-review-highlight="true"]');
  });
  await page.screenshot({ path: "/tmp/clean-video-source-diff-before.png" });
  await latest.getByRole("button", { name: "Review removed: Opening / Subtitle", exact: true }).click();
  await page.waitForFunction(() => {
    const node = document.querySelector('iframe[title="Live video preview"]').contentDocument?.querySelector('[data-clean-video-review-highlight="true"]');
    return node && getComputedStyle(node).borderTopColor === "rgb(236, 146, 146)";
  });
  assert.equal(await frame.locator('[data-clean-video-review-highlight="true"]').evaluate((node) => getComputedStyle(node).borderTopColor), "rgb(236, 146, 146)");
  assert.equal(await page.getByRole("button", { name: "Select Subtitle", exact: true }).getAttribute("data-diff-status"), "removed");
  await page.getByRole("button", { name: "After · v2", exact: true }).click();
  await page.getByText("Removed from After", { exact: false }).waitFor();
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe[title="Live video preview"]');
    return frame.contentWindow.location.href === frame.src && !frame.contentDocument.querySelector('#subtitle') && !frame.contentDocument.querySelector('[data-clean-video-review-highlight="true"]');
  });
  await latest.getByRole("button", { name: "Review added: Opening / Closing note", exact: true }).click();
  await frame.locator("#new-label").waitFor();
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe[title="Live video preview"]');
    return frame.contentWindow.location.href === frame.src && frame.contentDocument.querySelector('[data-clean-video-review-highlight="true"]');
  });
  assert.equal(await frame.locator('[data-clean-video-review-highlight="true"]').evaluate((node) => getComputedStyle(node).borderTopColor), "rgb(117, 207, 165)");
  await latest.getByRole("button", { name: "Review changed: Closing", exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Current video time"]')?.textContent?.startsWith("00:06.3"));
  await page.getByRole("button", { name: "Before · v1", exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Current video time"]')?.textContent?.startsWith("00:08.3"));
  assert.equal(await readFile(source, "utf8"), updated);
  assert.equal((await state(project)).current.id, version.id);
  await latest.locator(".editor-source-diff > summary").click();
  assert(await latest.locator('pre [data-line-kind="added"]').count());
  assert(await latest.locator('pre [data-line-kind="removed"]').count());
  await page.getByRole("button", { name: "Close version comparison", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('[aria-label="Review version changes"]'));
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe[title="Live video preview"]');
    return frame.contentWindow.location.href === frame.src && !frame.contentDocument.querySelector('[data-clean-video-review-highlight="true"]');
  });
  assert.equal(await page.getByRole("button", { name: "Select Main title", exact: true }).getAttribute("data-diff-status"), null);
  assert.deepEqual(errors, []);
  console.log("PASS source change cards, shared before/after player, source-linked highlights, added/removed targets, matching scene offsets, raw patches, read-only history and clean exit");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
