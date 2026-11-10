import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, atomic, listProjects, registry, uid } from "../lib/editor/storage.mjs";

const project = await createProject("Inline edit test");
const source = path.join(project.directory, "index.html");
const lock = { id: uid(), status: "working", pid: process.pid };
await acquire(project, lock);
try {
  const original = await readFile(source, "utf8");
  await writeFile(source, original.replace('>Inline edit test<', '><span id="title-word">Inline</span> edit test<'));
} finally { await release(project, { ...lock, status: "completed" }); }
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0" });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:5292/projects/${project.id}`);
  const frame = page.frameLocator('iframe[title="Live video preview"]');
  await frame.locator("#title-word").waitFor();
  const layer = page.getByRole("button", { name: "Select Main title", exact: true });
  await layer.waitFor();
  await frame.locator("#title-word").hover();
  await page.waitForFunction(() => document.querySelector('[aria-label="Select Main title"]')?.getAttribute('data-hovered') === 'true');
  await frame.locator("#title-word").click();
  const composer = page.getByRole("form", { name: "Edit selected content", exact: true });
  await composer.waitFor();
  assert.equal(await layer.getAttribute("data-inline-selected"), "true");
  assert.equal(await composer.locator("header").textContent(), "Opening / Main title");
  assert.equal(await frame.locator('[data-flask-selection="true"]').evaluate((node) => getComputedStyle(node).display), "block");
  const width = (await composer.boundingBox()).width;
  await page.getByRole("button", { name: "Zoom in video", exact: true }).click();
  assert.equal((await composer.boundingBox()).width, width);
  const bounds = await composer.boundingBox(), stage = await page.locator(".editor-stage").boundingBox();
  assert(bounds.x >= stage.x && bounds.x + bounds.width <= stage.x + stage.width);
  assert(bounds.y >= stage.y && bounds.y + bounds.height <= stage.y + stage.height);
  await page.getByRole("button", { name: "Fit video", exact: true }).click();
  await composer.getByRole("textbox", { name: "Describe inline edit", exact: true }).fill("Make this headline clearer.");
  await page.screenshot({ path: "/tmp/flask-inline-object.png" });
  await composer.getByRole("textbox", { name: "Describe inline edit", exact: true }).press("Escape");
  await composer.waitFor({ state: "detached" });
  await layer.click();
  await composer.waitFor();
  const ruler = await page.getByLabel("Select a video time range", { exact: true }).boundingBox();
  await page.mouse.dblclick(ruler.x + ruler.width / 40, ruler.y + ruler.height / 2);
  await page.mouse.dblclick(ruler.x + ruler.width * 3 / 40, ruler.y + ruler.height / 2);
  await composer.locator(".editor-inline-range").waitFor();
  const rangeLabel = await composer.locator(".editor-inline-range").textContent();
  await page.getByRole("button", { name: "Last frame", exact: true }).click();
  assert.equal(await composer.locator(".editor-inline-range").textContent(), rangeLabel);
  await composer.getByRole("textbox", { name: "Describe inline edit", exact: true }).fill("Change only this range.");
  let request;
  await page.route(`**/api/editor/projects/${project.id}/run`, async (route) => { request = route.request().postDataJSON(); await route.fulfill({ status: 400, json: { error: "Captured range without editing" } }); });
  await composer.getByRole("button", { name: "Apply inline edit", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Captured range" }).waitFor();
  assert(Math.abs(request.selection.time - 1) < .1);
  assert(Math.abs(request.selection.end - 3) < .1);
  assert.equal(request.references[0].label, "Main title");
  await page.unroute(`**/api/editor/projects/${project.id}/run`);
  await composer.getByRole("button", { name: "Close inline edit", exact: true }).click();
  await page.getByRole("button", { name: "First frame", exact: true }).click();
  await frame.locator("#title-word").click();
  await composer.waitFor();
  const chat = page.getByRole("textbox", { name: "Message Clippy", exact: true });
  await chat.fill("Keep this unsent chat draft.");
  await composer.getByRole("textbox", { name: "Describe inline edit", exact: true }).fill('Change this headline to "Focused inline edit". Keep every other text, layout, style and timing unchanged.');
  const started = page.waitForResponse((response) => response.url().endsWith("/run") && response.request().method() === "POST");
  await composer.getByRole("button", { name: "Apply inline edit", exact: true }).click();
  const response = await started;
  assert.equal(response.status(), 202);
  const job = await response.json();
  assert.equal(job.references[0].label, "Main title");
  assert.equal(job.selection.name, "Main title");
  assert.equal(job.selection.end, undefined);
  await composer.waitFor({ state: "detached" });
  assert.equal(await chat.inputValue(), "Keep this unsent chat draft.");
  await page.locator(".editor-busy").waitFor();
  await page.waitForFunction(() => !document.querySelector(".editor-busy"), null, { timeout: 240000 });
  const result = await state(project);
  assert.equal(result.run.status, "completed", result.run.error);
  assert.equal(result.preview.elements.find((item) => item.name === "Main title").text, "Focused inline edit");
  assert.equal(result.preview.elements.find((item) => item.name === "Subtitle").text, "Select something. Tell Clippy what to change.");
  assert.equal(result.preview.duration, 16);
  await page.getByRole("button", { name: "Select Main title", exact: true }).click();
  const rangeRuler = await page.getByLabel("Select a video time range", { exact: true }).boundingBox();
  await page.mouse.dblclick(rangeRuler.x + rangeRuler.width / 40, rangeRuler.y + rangeRuler.height / 2);
  await page.mouse.dblclick(rangeRuler.x + rangeRuler.width * 3 / 40, rangeRuler.y + rangeRuler.height / 2);
  await composer.getByRole("textbox", { name: "Describe inline edit", exact: true }).fill('Only during the selected 1–3 second interval, show this headline as "A focused moment". Keep "Focused inline edit" before and after the interval. Preserve styling, every other element, and the full video duration.');
  await composer.getByRole("button", { name: "Apply inline edit", exact: true }).click();
  await page.locator(".editor-busy").waitFor();
  await page.waitForFunction(() => !document.querySelector(".editor-busy"), null, { timeout: 240000 });
  const rangeResult = await state(project);
  assert.equal(rangeResult.run.status, "completed", rangeResult.run.error);
  assert.equal(rangeResult.preview.duration, 16);
  for (const [time, expected] of [[.5, "Focused inline edit"], [2, "A focused moment"], [4, "Focused inline edit"]]) {
    const ruler = await page.getByLabel("Select a video time range", { exact: true }).boundingBox();
    await page.mouse.click(ruler.x + ruler.width * time / 40, ruler.y + ruler.height / 2);
    await page.waitForFunction((time) => Math.abs(Number(document.querySelector('[aria-label="Current video time"]')?.dataset.seconds) - time) < .1, time);
    const visibleText = await frame.locator("h1").evaluateAll((nodes) => nodes.filter((node) => {
      for (let parent = node; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < .01) return false;
      }
      return node.getBoundingClientRect().width > 0;
    }).map((node) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const parts = [];
      while (walker.nextNode()) {
        let visible = true;
        for (let parent = walker.currentNode.parentElement; parent; parent = parent.parentElement) {
          const style = getComputedStyle(parent);
          if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < .01) { visible = false; break; }
        }
        if (visible) parts.push(walker.currentNode.textContent);
      }
      return parts.join("").replace(/\s+/g, " ").trim();
    }));
    assert(visibleText.includes(expected), JSON.stringify({ time, expected, visibleText }));
    assert(!visibleText.includes(expected === "A focused moment" ? "Focused inline edit" : "A focused moment"), JSON.stringify({ time, visibleText }));
  }
  assert.deepEqual(errors, []);
  console.log("PASS nested-object ownership, hover and layer links, inline positioning, stable selected ranges, explicit target requests, preserved chat draft and real object/range edits");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
