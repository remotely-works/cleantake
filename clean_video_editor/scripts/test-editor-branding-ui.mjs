import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject } from "../lib/editor/api.mjs";
import { atomic, listProjects, registry } from "../lib/editor/storage.mjs";

const project = await createProject("Clean video branding");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:5292/projects/${project.id}`);
  await page.frameLocator('iframe[title="Live video preview"]').locator("#main-title").waitFor();
  assert.equal(await page.title(), "clean_video — Video Editor");
  assert.equal(await page.locator(".editor-brand").textContent(), "clean_video");
  await page.getByRole("button", { name: "Clippy", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "CleanTake", exact: true }).count(), 0);
  const input = page.getByRole("textbox", { name: "Message Clippy", exact: true });
  await input.fill("@cli");
  await page.getByRole("option", { name: "Agent: Clippy", exact: true }).click();
  assert.equal(await input.inputValue(), "@clippy ");
  await page.getByRole("button", { name: "Remove reference: Clippy", exact: true }).waitFor();
  await input.fill("@clippy /tr");
  await page.getByRole("option", { name: "/trim", exact: true }).click();
  assert.equal(await input.inputValue(), "@clippy /trim @");
  await page.getByRole("option", { name: "Scenes", exact: true }).click();
  await page.getByRole("option", { name: "Scenes: Opening", exact: true }).click();
  assert.equal(await page.locator(".editor-reference-chip").count(), 2);
  await input.fill("@clippy /comp");
  await page.getByRole("option", { name: "/compare", exact: true }).waitFor();
  await input.press("Escape");
  await input.fill("@cleantake");
  assert.equal(await page.getByRole("option", { name: "Agent: CleanTake", exact: true }).count(), 0);
  await input.fill("@clippy ");
  await page.screenshot({ path: "/tmp/clean-video-clippy.png" });
  await page.goto("http://127.0.0.1:5292/projects");
  assert.equal((await page.locator(".editor-brand").textContent()).trim(), "clean_video");
  await page.goto("http://127.0.0.1:5292/assets");
  const wordmark = page.locator(".app-navigation .editor-brand");
  assert.equal((await wordmark.textContent()).trim(), "clean_video");
  assert.equal(await wordmark.evaluate((node) => getComputedStyle(node).backgroundImage), "none");
  for (const route of ["/about", "/features", "/security", "/privacy-policy", "/mcp"]) {
    await page.goto("http://127.0.0.1:5292" + route);
    const text = await page.locator("body").innerText();
    assert(text.includes("clean_video"), route);
    assert(!/flask(?:\.do|_do)?/i.test(text), route + " contains retired branding");
    await page.getByRole("link", { name: /Open (?:editor|clean_video)/ }).first().waitFor();
  }
  for (const route of ["/pricing", "/flask-vs-frame-io"]) {
    await page.goto("http://127.0.0.1:5292" + route);
    assert(new URL(page.url()).pathname === "/features");
  }
  for (const route of ["/llms.txt", "/llms-full.txt", "/sitemap.xml"]) {
    const response = await page.request.get("http://127.0.0.1:5292" + route);
    assert(response.ok());
    assert(!/flask(?:\.do|_do)?/i.test(await response.text()), route);
  }
  assert.deepEqual(errors, []);
  console.log("PASS clean_video title/library/editor/uploaded-media branding, Clippy controls, @clippy tagging, commands after agent mentions and legacy-name removal");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
