import assert from "node:assert/strict";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { atomic, listProjects, projectsRoot, registerProject, registry, uid } from "../lib/editor/storage.mjs";

const origin = "http://127.0.0.1:5292";
const seed = await createProject("Other folder video");
const made = [seed];
const directory = path.join(projectsRoot, `Navigation ${uid()}`);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const name of ["First film", "Second film"]) {
    const target = path.join(directory, name);
    await mkdir(target);
    await cp(path.join(seed.directory, "assets"), path.join(target, "assets"), { recursive: true });
    await writeFile(path.join(target, "index.html"), (await readFile(path.join(seed.directory, "index.html"), "utf8")).replaceAll("Other folder video", name));
    made.push(await registerProject(target, name));
  }
  const [, first, second] = made;
  const data = await state(first);
  assert.deepEqual(data.siblings.map((item) => item.id), [first.id, second.id]);
  assert.equal(data.project.folder.name, path.basename(directory));
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/projects/${first.id}`);
  await page.getByRole("button", { name: "Choose video: First film", exact: true }).click();
  assert.equal(await page.locator("#editor-video-menu a").count(), 2);
  await page.locator("#editor-video-menu").getByRole("link", { name: "Second film", exact: true }).click();
  await page.waitForURL(`**/projects/${second.id}`);
  await page.getByRole("button", { name: "Choose video: Second film", exact: true }).waitFor();
  await page.frameLocator('iframe[title="Live video preview"]').locator("#main-title").filter({ hasText: "Second film" }).waitFor();
  await page.getByRole("button", { name: "Choose scene: Opening", exact: true }).click();
  await page.getByRole("button", { name: "Go to scene: Closing", exact: true }).click();
  assert.equal(await page.getByLabel("Current video time", { exact: true }).getAttribute("data-seconds"), "8");
  assert(await page.getByRole("button", { name: "Choose scene: Closing", exact: true }).isVisible());
  await page.getByRole("button", { name: "Choose scene: Closing", exact: true }).click();
  await page.getByRole("button", { name: "Go to scene: Opening", exact: true }).click();
  assert.equal(await page.getByLabel("Current video time", { exact: true }).getAttribute("data-seconds"), "0");
  await page.getByRole("link", { name: path.basename(directory), exact: true }).click();
  await page.waitForURL(`**/projects?folder=${data.project.folder.id}`);
  assert.equal(await page.locator(".editor-project-card").count(), 2);
  assert(await page.getByRole("heading", { name: path.basename(directory), exact: true }).isVisible());
  await page.getByRole("link", { name: "← Media library", exact: true }).click();
  await page.getByRole("heading", { name: "Media library", exact: true }).waitFor();
  await page.goto(`${origin}/projects/${second.id}`);
  await page.getByRole("link", { name: "Home — media library", exact: true }).click();
  await page.getByRole("heading", { name: "Media library", exact: true }).waitFor();
  await page.goto(`${origin}/projects/${second.id}`);
  await page.getByRole("button", { name: "Choose video: Second film", exact: true }).click();
  const menu = await page.locator("#editor-video-menu").boundingBox();
  assert(menu.x >= 0 && menu.x + menu.width <= page.viewportSize().width);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#editor-video-menu").count(), 0);
  await page.getByRole("button", { name: "Choose scene: Opening", exact: true }).click();
  await page.screenshot({ path: "/tmp/cleantake-editor-breadcrumbs.png" });
  assert.deepEqual(errors, []);
  console.log("PASS folder-scoped video navigation, editor reset on switching, scene seeking, folder library, home, video menus and Escape");
} finally {
  await browser.close();
  await rm(seed.directory, { recursive: true, force: true });
  await rm(directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => !made.some((project) => project.id === item.id)));
}
