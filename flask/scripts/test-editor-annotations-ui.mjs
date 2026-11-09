import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject } from "../lib/editor/api.mjs";
import { atomic, registry, listProjects } from "../lib/editor/storage.mjs";

const origin = "http://127.0.0.1:5292";
const project = await createProject("A little room to create");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/projects/${project.id}`);
  await page.frameLocator('iframe[title="Live video preview"]').locator("#main-title").waitFor();
  assert(await page.getByRole("button", { name: "Choose scene: Opening", exact: true }).isVisible());
  assert.equal(await page.locator(".editor-top-actions .editor-save-status").textContent().then((text) => text.trim()), "● Saved");
  assert.equal(await page.locator(".editor-center .editor-canvas-tools").count(), 0);
  await page.getByRole("button", { name: "Feedback (0)", exact: true }).click();
  const rail = await page.locator(".editor-panel-rail").boundingBox();
  const panel = await page.locator(".editor-right").boundingBox();
  const video = await page.locator(".editor-center").boundingBox();
  assert(video.x + video.width <= rail.x && rail.x + rail.width <= panel.x);
  assert.equal(await page.getByRole("toolbar", { name: "Annotation tools" }).count(), 0);
  const annotate = page.getByRole("button", { name: "Annotate", exact: true });
  const annotateBox = await annotate.boundingBox();
  const collapseBox = await page.getByRole("button", { name: "Collapse sidebar" }).boundingBox();
  assert(annotateBox.y + annotateBox.height < collapseBox.y);
  assert(collapseBox.y + collapseBox.height >= rail.y + rail.height - 8);
  await annotate.click();
  await page.getByRole("button", { name: "Red pen", exact: true }).click();
  const canvas = page.locator(".editor-drawing");
  const box = await canvas.boundingBox();
  const geometry = await page.locator(".editor-picture").evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const stage = node.closest(".editor-stage").getBoundingClientRect();
    return { ratio: rect.width / rect.height, contained: rect.top >= stage.top && rect.bottom <= stage.bottom, radius: getComputedStyle(node).borderRadius };
  });
  assert(Math.abs(geometry.ratio - 16 / 9) < 0.02);
  assert(geometry.contained);
  assert.equal(geometry.radius, "12px");
  async function assertOverlay() {
    const overlay = await page.getByRole("toolbar", { name: "Annotation tools" }).boundingBox();
    const preview = await page.locator(".editor-stage").boundingBox();
    assert(overlay.x >= preview.x && overlay.x + overlay.width <= preview.x + preview.width);
    assert(overlay.y >= preview.y && overlay.y + overlay.height <= preview.y + preview.height);
    const viewport = page.viewportSize();
    if (viewport.width > 750) {
      const icon = await annotate.boundingBox();
      assert(icon.x - overlay.x - overlay.width >= 0 && icon.x - overlay.x - overlay.width <= 28);
      const done = await page.getByRole("button", { name: "Done drawing", exact: true }).boundingBox();
      assert(Math.abs(icon.y + icon.height / 2 - done.y - done.height / 2) <= 8);
    }
    assert(await page.locator(".editor-stage").evaluate((node) => parseFloat(getComputedStyle(node).paddingBottom) <= 14));
  }
  await assertOverlay();
  const paletteBox = await page.getByRole("toolbar", { name: "Annotation tools" }).boundingBox();
  assert(paletteBox.x + paletteBox.width < annotateBox.x);
  assert(paletteBox.width <= 56 && paletteBox.height > paletteBox.width * 3);
  const swatches = await page.getByRole("group", { name: "Pen colors", exact: true }).getByRole("button").all();
  const firstSwatch = await swatches[0].boundingBox();
  const lastSwatch = await swatches.at(-1).boundingBox();
  assert(Math.abs(firstSwatch.x - lastSwatch.x) < 1 && lastSwatch.y > firstSwatch.y);
  const toolsWidth = (await page.getByRole("toolbar", { name: "Annotation tools" }).boundingBox()).width;
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  assert.equal((await page.getByRole("toolbar", { name: "Annotation tools" }).boundingBox()).width, toolsWidth);
  await page.getByRole("button", { name: "150%", exact: true }).click();
  await page.getByRole("button", { name: "200%", exact: true }).click();
  await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.55, { steps: 15 });
  await page.mouse.up();
  assert.equal(await page.locator("[data-annotation-stroke]").count(), 1);
  assert.equal(await page.locator("[data-annotation-stroke]").getAttribute("stroke"), "#ff453a");
  assert.equal(await page.locator("[data-annotation-stroke]").getAttribute("stroke-linecap"), "round");
  await page.getByRole("button", { name: "Undo drawing", exact: true }).click();
  assert.equal(await page.locator("[data-annotation-stroke]").count(), 0);
  await page.getByRole("button", { name: "Redo drawing", exact: true }).click();
  assert.equal(await page.locator("[data-annotation-stroke]").count(), 1);
  await page.getByRole("button", { name: "Blue pen", exact: true }).click();
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.2);
  assert.equal(await page.locator("[data-annotation-stroke]").count(), 2);
  await page.getByRole("button", { name: "Clear drawing", exact: true }).click();
  assert.equal(await page.locator("[data-annotation-stroke]").count(), 0);
  await page.getByRole("button", { name: "Redo drawing", exact: true }).click();
  assert.equal(await page.locator("[data-annotation-stroke]").count(), 2);
  await page.getByLabel("Write feedback").fill("Give this title a little more room.");
  await page.screenshot({ path: "/tmp/cleantake-editor-restored.png" });
  await page.getByRole("button", { name: "Done drawing", exact: true }).click();
  assert.equal(await page.locator(".editor-pen-colors").count(), 0);
  assert.equal(await page.getByRole("toolbar", { name: "Annotation tools" }).count(), 0);
  assert.equal(await annotate.getAttribute("aria-pressed"), "false");
  const submitted = page.waitForResponse((response) => response.url().endsWith("/comments") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Add comment", exact: true }).click();
  const response = await submitted;
  assert.equal(response.status(), 201);
  const comment = await response.json();
  assert.equal(comment.strokes.length, 2);
  assert.equal(comment.strokes[0].color, "#ff453a");
  await page.locator(".editor-message .context-chip").click();
  assert.equal(await page.locator("[data-annotation-stroke]").count(), 2);
  await page.getByRole("button", { name: "Annotate", exact: false }).click();
  assert(await page.getByRole("button", { name: "Redo drawing", exact: true }).isDisabled());
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert((await page.getByLabel("Playhead", { exact: true }).boundingBox()).width >= 40);
  const toolbar = await page.getByRole("toolbar", { name: "Annotation tools" }).boundingBox();
  assert(toolbar.x >= 0 && toolbar.x + toolbar.width <= 390);
  await assertOverlay();
  await page.screenshot({ path: "/tmp/cleantake-editor-restored-mobile.png", fullPage: true });
  await annotate.click();
  assert.equal(await page.getByRole("toolbar", { name: "Annotation tools" }).count(), 0);
  const source = path.join(project.directory, "index.html");
  await writeFile(source, (await readFile(source, "utf8"))
    .replace('data-width="1920" data-height="1080"', 'data-width="1080" data-height="1920"')
    .replace('width:1920px;height:1080px', 'width:1080px;height:1920px'));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload();
  await page.frameLocator('iframe[title="Live video preview"]').locator("#main-title").waitFor();
  await annotate.click();
  const portrait = await page.locator(".editor-picture").boundingBox();
  const stage = await page.locator(".editor-stage").boundingBox();
  assert(portrait.width < stage.width * 0.6);
  await assertOverlay();
  await page.screenshot({ path: "/tmp/cleantake-editor-portrait-annotations.png" });
  assert.deepEqual(errors, []);
  console.log("PASS right sidebar with icons before panels, bottom annotation toggle, bottom-right overlay and reclaimed preview space on desktop/mobile, fitted rounded preview, pen colors, strokes and taps, undo, redo, clear recovery, submitted annotations, stale undo reset, mobile toolbar");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
