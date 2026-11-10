import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { atomic, listProjects, registry } from "../lib/editor/storage.mjs";
const origin = "http://127.0.0.1:5292";
const userAgent = "OpenAI File Downloader, XaiImageApiFetch/1.0";
async function api(route, method = "GET", body) {
  const response = await fetch(origin + route, { method, headers: { "User-Agent": userAgent, ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }) }, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) });
  const value = await response.json();
  assert(response.ok, JSON.stringify(value));
  return value;
}
const bytes = await readFile(new URL("../public/demo/gesture.mp4", import.meta.url));
async function upload(versionOf) {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "video/mp4" }), "Unified workspace.mp4");
  if (versionOf) form.append("versionOf", versionOf);
  return api("/api/upload", "POST", form);
}
let asset, project;
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const first = await upload(); asset = first.asset;
  const second = await upload(asset.id);
  project = await api(`/api/projects/${asset.id}`, "POST");
  assert.equal(Object.keys(project.mediaVersions).length, 2);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, userAgent });
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/a/${asset.id}`);
  await page.waitForURL(`**/projects/${project.id}`);
  await page.frameLocator('iframe[title="Live video preview"]').locator("video").waitFor();
  await page.getByRole("button", { name: "Feedback (0)", exact: true }).click();
  await page.getByRole("textbox", { name: "Comment Editor", exact: true }).fill("Keep the opening simple.");
  await page.getByRole("button", { name: "Submit Feedback", exact: true }).click();
  await page.locator(".editor-feedback-comment").getByText("Keep the opening simple.", { exact: true }).waitFor();
  const feedback = (await api("/api/state")).feedback.find((item) => item.body === "Keep the opening simple.");
  assert.equal(feedback.versionId, second.version.id);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByLabel("Passphrase", { exact: true }).fill("private-review");
  await page.getByRole("button", { name: "Create review link", exact: true }).click();
  const url = await page.getByLabel("Review link", { exact: true }).inputValue();
  const shared = await context.newPage();
  await shared.goto(url);
  await shared.getByLabel("Review passphrase").fill("private-review");
  await shared.getByRole("button", { name: "Open review", exact: true }).click();
  await shared.frameLocator('iframe[title="Shared video"]').locator("video").waitFor();
  await shared.getByLabel("Your name", { exact: true }).fill("Maya");
  await shared.getByLabel("Feedback time", { exact: true }).fill("0.1");
  await shared.getByLabel("Shared feedback", { exact: true }).fill("Give this frame more space.");
  const posting = shared.waitForResponse((response) => response.url().endsWith("/comments") && response.request().method() === "POST");
  await shared.getByRole("button", { name: "Add comment", exact: true }).click();
  assert.equal((await posting).status(), 200);
  await shared.locator(".editor-feedback-comment").getByText("Give this frame more space.", { exact: true }).waitFor();
  const saved = await api(`/api/editor/projects/${project.id}`);
  const comment = saved.messages.find((item) => item.text === "Give this frame more space.");
  assert.equal(comment.author, "Maya"); assert.equal(comment.selection.time, 0.1);
  await page.goto(`${origin}/a/${first.version.id}?pin=1`);
  await page.waitForURL(`**/projects/${project.id}?version=*`);
  assert.equal(new URL(page.url()).searchParams.get("version"), project.mediaVersions[first.version.id].checkpointId);
  assert.deepEqual(errors, []);
  console.log("PASS uploaded versions use one editor, shared feedback storage, protected review links, timestamps and old pinned URLs");
} finally {
  await browser.close();
  if (asset) await api(`/api/assets/${asset.id}`, "DELETE");
  if (project) { await rm(project.directory, { recursive: true, force: true }); await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id)); }
}
