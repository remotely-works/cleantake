import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { api, createProject, state } from "../lib/editor/api.mjs";
import { acquire, atomic, checkpoint, checkpoints, listProjects, registry, release, uid } from "../lib/editor/storage.mjs";
import { origin } from "./ui-test.mjs";

const square = (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="${color}"/></svg>`;
const project = await createProject("Assets panel test");
const source = path.join(project.directory, "index.html");
const lock = { id: uid(), status: "working", pid: process.pid };
await acquire(project, lock);
try {
  await writeFile(path.join(project.directory, "assets/logo.svg"), square("#7256de"));
  await writeFile(source, (await readFile(source, "utf8")).replace("</main>", '<img id="logo" data-name="Logo" src="assets/logo.svg" data-start="0" data-duration="16" data-track-index="5"></main>'));
  await checkpoint(project, "Logo", lock.id);
} finally { await release(project, { ...lock, status: "completed" }); }
const files = await mkdtemp(path.join(tmpdir(), "clean-video-assets-"));
await writeFile(path.join(files, "badge.svg"), square("#ff6a3d"));
await writeFile(path.join(files, "badge-v2.svg"), square("#3dbbff"));
await writeFile(path.join(files, "badge.png"), "not an svg");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/projects/${project.id}`);
  await page.frameLocator('iframe[title="Live video preview"]').locator("#main-title").waitFor();
  await page.getByRole("navigation", { name: "Editor panels", exact: true }).getByRole("button", { name: "Assets", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Assets", exact: true });
  const logo = panel.locator('[data-asset-path="assets/logo.svg"]');
  await logo.getByText("Used by Logo").waitFor();
  assert(await logo.getByRole("button", { name: "Delete logo.svg", exact: true }).isDisabled());
  const versions = (await checkpoints(project)).length;

  await panel.getByLabel("Add project assets", { exact: true }).setInputFiles(path.join(files, "badge.svg"));
  const badge = panel.locator(".editor-asset").filter({ hasText: "badge.svg" });
  await badge.getByText("Not used yet").waitFor();
  const badgePath = await badge.getAttribute("data-asset-path");
  assert.match(badgePath, /^assets\/[a-f0-9]{16}-badge\.svg$/);
  assert.equal((await checkpoints(project)).length, versions + 1);

  await badge.getByRole("button", { name: /^Mention .*badge\.svg in chat$/ }).click();
  assert.match(await page.getByLabel("Message Clippy").inputValue(), /badge/);
  await page.getByRole("navigation", { name: "Editor panels", exact: true }).getByRole("button", { name: "Assets", exact: true }).click();

  const wrongType = await api(new Request(`${origin}/api/editor/projects/${project.id}/assets/replace?path=${encodeURIComponent(badgePath)}&name=badge.png`, { method: "PUT", body: await readFile(path.join(files, "badge.png")) }));
  assert.equal(wrongType.status, 400);
  page.once("filechooser", (chooser) => chooser.setFiles(path.join(files, "badge-v2.svg")));
  const replaced = page.waitForResponse((response) => response.url().includes("/assets/replace") && response.request().method() === "PUT");
  await badge.getByRole("button", { name: /^Replace .*badge\.svg$/ }).click();
  assert.equal((await replaced).status(), 200);
  assert((await readFile(path.join(project.directory, badgePath), "utf8")).includes("#3dbbff"));
  assert.equal((await checkpoints(project)).length, versions + 2);

  const used = await api(new Request(`${origin}/api/editor/projects/${project.id}/assets/delete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "assets/logo.svg" }) }));
  assert.equal(used.status, 409);
  assert.match((await used.json()).error, /still used by index\.html/);
  await badge.getByRole("button", { name: /^Delete .*badge\.svg$/ }).click();
  await badge.waitFor({ state: "detached" });
  assert.equal((await checkpoints(project)).length, versions + 3);
  assert(!(await state(project)).preview.assets.some((asset) => asset.path === badgePath));
  assert.deepEqual(errors, []);
  console.log("PASS assets panel lists usage, adds, mentions in chat, replaces same-type files, refuses other types, and protects files in use");
} finally {
  await browser.close();
  await rm(files, { recursive: true, force: true });
  await rm(project.directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
