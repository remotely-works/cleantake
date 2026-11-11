import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, checkpoint, atomic, listProjects, registry, uid } from "../lib/editor/storage.mjs";
import { origin } from "./ui-test.mjs";

const project = await createProject("Version cards test");
const source = path.join(project.directory, "index.html");
const original = await readFile(source, "utf8");
const snapshots = [];
const headers = { "User-Agent": "clean_video" };
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (let i = 1; i <= 4; i++) {
    const run = { id: uid(), status: "working", pid: process.pid };
    await acquire(project, run);
    try {
      await writeFile(source, original.replaceAll("Version cards test", `Snapshot ${i}`).replace('data-duration="16"', `data-duration="${16 + i * 2}"`).replace("#f3f0e9", ["#c9dbea", "#dfc9ea", "#eac9c9", "#c9ead2"][i - 1]));
      snapshots.push(await checkpoint(project, `Cut ${i}`, run.id));
    } finally { await release(project, { ...run, status: "completed" }); }
  }
  const liveSource = await readFile(source, "utf8");
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/projects/${project.id}`);
  const preview = page.frameLocator('iframe[title="Live video preview"]');
  await preview.locator("#main-title").filter({ hasText: "Snapshot 4" }).waitFor();
  await page.getByRole("button", { name: "Version history", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Version history", exact: true });
  assert.equal(await panel.locator(".editor-version-card").count(), 5);
  const currentVersion = panel.getByLabel("Current version", { exact: true });
  assert.equal(await currentVersion.textContent(), "Current · v5");
  assert(await panel.locator(".editor-history-list").evaluate((node) => node.scrollHeight > node.clientHeight));
  const latest = panel.locator(`[data-version-id="${snapshots[3].id}"]`);
  await page.waitForFunction((id) => document.querySelector(`[data-version-id="${id}"] img`)?.naturalWidth > 0, snapshots[3].id);
  assert.equal(await latest.getByRole("button", { name: /^View version/ }).getAttribute("aria-pressed"), "true");
  const older = panel.locator(`[data-version-id="${snapshots[0].id}"]`);
  await older.scrollIntoViewIfNeeded();
  assert(await currentVersion.isVisible());
  assert.equal(await currentVersion.textContent(), "Current · v5");
  await page.waitForFunction((id) => document.querySelector(`[data-version-id="${id}"] img`)?.naturalWidth > 0, snapshots[0].id);
  const oldImage = await fetch(origin + await older.locator("img").getAttribute("src"), { headers });
  const newImage = await fetch(origin + await latest.locator("img").getAttribute("src"), { headers });
  const hash = async (response) => createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
  assert.notEqual(await hash(oldImage), await hash(newImage));
  await older.getByRole("button", { name: /^View version/ }).click();
  await preview.locator("#main-title").filter({ hasText: "Snapshot 1" }).waitFor();
  assert.equal(await page.getByLabel("Total video time", { exact: true }).textContent(), "00:18.000");
  assert.equal(await page.getByRole("button", { name: "Cut at playhead", exact: true }).count(), 0);
  assert.equal(await readFile(source, "utf8"), liveSource);
  assert.equal((await state(project)).preview.duration, 24);
  await older.locator("summary").filter({ hasText: "Code and context" }).click();
  assert(await older.getByText("Cut 1", { exact: true }).isVisible());
  await page.screenshot({ path: "/tmp/cleantake-version-cards.png" });
  await panel.getByRole("button", { name: "Back to current", exact: true }).click();
  await preview.locator("#main-title").filter({ hasText: "Snapshot 4" }).waitFor();
  await older.getByRole("button", { name: /^View version/ }).click();
  await preview.locator("#main-title").filter({ hasText: "Snapshot 1" }).waitFor();
  await page.getByRole("navigation", { name: "Editor panels", exact: true }).getByRole("button", { name: "Feedback (0)", exact: true }).click();
  const commentResponse = page.waitForResponse((response) => response.url().endsWith("/comments") && response.request().method() === "POST");
  await page.getByRole("textbox", { name: "Comment Editor", exact: true }).fill("Feedback on the first cut.");
  await page.getByRole("button", { name: "Submit Feedback", exact: true }).click();
  assert.equal((await (await commentResponse).json()).revision, snapshots[0].signature.slice(0, 12));
  await page.getByRole("button", { name: "Version history", exact: true }).click();
  await older.scrollIntoViewIfNeeded();
  await older.locator(".editor-version-menu summary").click();
  const restored = page.waitForResponse((response) => response.url().endsWith("/restore") && response.request().method() === "POST");
  await older.getByRole("menuitem", { name: "Restore", exact: true }).click();
  assert.equal((await restored).status(), 200);
  await page.waitForFunction(() => !document.querySelector('.editor-viewing-version'));
  await preview.locator("#main-title").filter({ hasText: "Snapshot 1" }).waitFor();
  assert((await readFile(source, "utf8")).includes("Snapshot 1"));
  assert.equal((await state(project)).checkpoints.length, 6);
  await page.waitForFunction(() => document.querySelector('[aria-label="Current version"]')?.textContent === "Current · v6");
  assert.deepEqual(errors, []);
  console.log("PASS scrollable version cards, frozen thumbnails, main-viewer selection, read-only history, historical feedback, current return and explicit restore");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
