import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, checkpoint, message, atomic, registry, listProjects, uid } from "../lib/editor/storage.mjs";

const project = await createProject("Chat scrolling");
const source = path.join(project.directory, "index.html");
const original = await readFile(source, "utf8");
const browser = await chromium.launch({ channel: "chrome", headless: true });
async function turn(text, title) {
  const run = { id: uid(), status: "working", pid: process.pid };
  await acquire(project, run);
  try {
    const request = await message(project, { role: "user", text, runId: run.id, mode: "edit", selection: { name: "Main title", time: 1 }, references: [{ kind: "scene", id: "opening", token: "@Opening", label: "Opening" }] });
    await checkpoint(project, "Before request", run.id);
    await atomic(source, original.replace("Chat scrolling</h1>", title + "</h1>"));
    await checkpoint(project, text, run.id);
    await message(project, { role: "activity", runId: run.id, activity: { id: uid(), label: "Edit title", state: "completed", details: "Updated the selected title." } });
    await message(project, { role: "assistant", text: `Changed to ${title}`, runId: run.id });
    return request;
  } finally { await release(project, { ...run, status: "completed" }); }
}
try {
  for (let i = 0; i < 25; i++) await message(project, { role: "assistant", text: `Earlier conversation ${i}. A complete paragraph with enough height to test reading history while playback and new activity continue.` });
  const first = await turn("@Opening Use the first title", "First title");
  const second = await turn("@Opening Use the second title", "Second title");
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0" });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://127.0.0.1:5292" });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:5292/projects/${project.id}`);
  const frame = page.frameLocator('iframe[title="Live video preview"]');
  await frame.locator("#main-title").filter({ hasText: "Second title" }).waitFor();
  const input = page.getByRole("textbox", { name: "Message Clippy", exact: true });
  const scroller = page.locator(".editor-messages");
  const lastResponse = page.locator(".editor-message.assistant").filter({ hasText: "Changed to Second title" });
  assert(await lastResponse.getByRole("button", { name: "Undo this turn", exact: true }).isVisible());
  await lastResponse.getByRole("button", { name: "Copy response", exact: true }).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "Changed to Second title");
  assert.equal(await page.locator(".editor-message.user").getByRole("button", { name: "Undo this turn", exact: true }).count(), 0);
  await page.waitForFunction(() => { const node = document.querySelector('.editor-messages'); return node.scrollHeight - node.clientHeight - node.scrollTop < 4; });
  await scroller.evaluate((node) => { node.scrollTop = 100; });
  await page.getByRole("button", { name: "Jump to latest", exact: true }).waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Current video time"]')?.textContent > '00:01.000');
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  assert(Math.abs(await scroller.evaluate((node) => node.scrollTop) - 100) < 3);
  await input.fill("Typing must not move the conversation.");
  assert(Math.abs(await scroller.evaluate((node) => node.scrollTop) - 100) < 3);
  await message(project, { role: "assistant", text: "New activity while you read." });
  await page.getByText("New activity while you read.", { exact: true }).waitFor();
  assert(Math.abs(await scroller.evaluate((node) => node.scrollTop) - 100) < 3);
  await page.getByRole("button", { name: "Version history", exact: true }).click();
  await page.getByRole("button", { name: "Clippy", exact: true }).click();
  assert(Math.abs(await scroller.evaluate((node) => node.scrollTop) - 100) < 3);
  await page.getByRole("button", { name: "Jump to latest", exact: true }).click();
  await message(project, { role: "assistant", text: "Follow the next update." });
  await page.getByText("Follow the next update.", { exact: true }).waitFor();
  await page.waitForFunction(() => { const node = document.querySelector('.editor-messages'); return node.scrollHeight - node.clientHeight - node.scrollTop < 4; });
  await page.locator(".editor-message.assistant").filter({ hasText: "Changed to First title" }).getByRole("button", { name: "Undo this turn", exact: true }).click();
  await page.waitForFunction((text) => document.querySelector('textarea[aria-label="Message Clippy"]')?.value === text, first.text);
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Message Clippy');
  await frame.locator("#main-title").filter({ hasText: "Chat scrolling" }).waitFor();
  assert.equal(await page.locator(".editor-message.user").filter({ hasText: first.text }).count(), 0);
  assert.equal(await page.locator(".editor-message.user").filter({ hasText: second.text }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "Remove reference: Opening", exact: true }).count(), 1);
  assert.equal(await page.getByText("Follow the next update.", { exact: true }).count(), 0);
  await page.reload();
  assert.equal(await input.inputValue(), first.text);
  await page.getByRole("button", { name: "Redo turn", exact: true }).click();
  await frame.locator("#main-title").filter({ hasText: "Second title" }).waitFor();
  await page.getByText("Follow the next update.", { exact: true }).waitFor();
  assert.equal(await input.inputValue(), "");
  assert.equal((await state(project)).chatHistory.redo, null);
  assert.deepEqual(errors, []);
  await page.screenshot({ path: "/tmp/clean-video-chat-undo-redo.png" });
  console.log("PASS smart follow, reading during playback/typing/new activity, sidebar scroll preservation, undo context/refocus, reload persistence and redo");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
