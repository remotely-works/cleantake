import assert from "node:assert/strict";
import { readFile, writeFile, rm, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { api, createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, atomic, listProjects, registry, uid } from "../lib/editor/storage.mjs";
import { resolveReferences } from "../lib/editor/references.mjs";
import { steer } from "../lib/editor/runs.mjs";

const project = await createProject("Mention references test");
const temporary = await mkdtemp(path.join(tmpdir(), "flask-references-"));
const logo = path.join(temporary, "logo.svg");
await writeFile(logo, '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#7256de"/></svg>');
const origin = "http://127.0.0.1:5292";
const headers = { "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0", "Content-Type": "application/json" };
const response = await api(new Request(`${origin}/api/editor/projects/${project.id}/comments`, { method: "POST", headers, body: JSON.stringify({ text: 'Replace the Main title text with "Mention-powered editing". Keep all other text, design, layout and timing unchanged.', selection: { name: "Main title", time: 0 }, strokes: [] }) }));
const annotation = await response.json();
const initial = await state(project);
const source = path.join(project.directory, "index.html");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  await assert.rejects(resolveReferences(project, [{ kind: "asset", id: "../../secret" }]), /no longer exists/);
  const run = { id: uid(), status: "working", pid: process.pid };
  await acquire(project, run);
  try {
    const steered = await steer(project, "Use this annotation", [{ kind: "annotation", id: annotation.id, token: "@annotation-1" }]);
    assert.equal(steered.references[0].annotation.text, annotation.text);
  } finally { await release(project, { ...run, status: "completed" }); }
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, userAgent: headers["User-Agent"] });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/projects/${project.id}`);
  await page.frameLocator('iframe[title="Live video preview"]').locator("#main-title").waitFor();
  assert.equal(await page.getByRole("button", { name: "Assets", exact: true }).count(), 0);
  const staleState = await state(project);
  let releaseStale;
  let pollStarted;
  let holdPoll = true;
  const held = new Promise((resolve) => { releaseStale = resolve; });
  const startedPoll = new Promise((resolve) => { pollStarted = resolve; });
  await page.route(`${origin}/api/editor/projects/${project.id}`, async (route) => {
    if (!holdPoll) return route.continue();
    holdPoll = false; pollStarted(); await held;
    await route.fulfill({ json: staleState });
  });
  await startedPoll;
  const uploaded = page.waitForResponse((response) => response.url().includes(`/${project.id}/upload`) && response.request().method() === "PUT");
  await page.getByLabel("Upload chat assets", { exact: true }).setInputFiles(logo);
  await uploaded;
  releaseStale();
  const input = page.getByRole("textbox", { name: "Message Clippy", exact: true });
  await page.getByRole("button", { name: "Remove reference: logo.svg", exact: true }).waitFor();
  const currentPreview = (await state(project)).preview.revision;
  await page.waitForFunction((revision) => document.querySelector('iframe[title="Live video preview"]')?.src.includes(`v=${revision}`), currentPreview);
  assert((await input.inputValue()).includes("@logo.svg"));
  await page.getByRole("button", { name: "Remove reference: logo.svg", exact: true }).click();
  await input.fill("@");
  const menu = page.getByRole("listbox", { name: "Project references", exact: true });
  assert.deepEqual(await menu.getByRole("option").evaluateAll((items) => items.map((item) => item.getAttribute("aria-label"))), ["In view", "Video: Entire video", "Brief", "Brand", "Assets", "Scenes", "Layers", "Comments", "Versions", "Agent: Clippy"]);
  await input.press("Escape");
  assert.equal(await menu.count(), 0);
  await input.fill("Apply ");
  async function mention(query, name, suffix = " ") {
    await input.fill(await input.inputValue() + "@" + query);
    await page.getByRole("option", { name, exact: true }).click();
    await input.fill(await input.inputValue() + suffix);
  }
  await mention("comment", "Comments: Jan Carbonell · Main title · 0:00", "to ");
  await mention("main", "Layers: Main title", "in ");
  await mention("opening", "Scenes: Opening", ". Use ");
  await mention("v1", "Versions: v1", "only as reference. Keep ");
  await mention("logo", "Assets: logo.svg", "available but do not add it to the video. Preserve all other content.");
  assert.equal(await page.locator(".editor-reference-chip").count(), 5);
  await page.screenshot({ path: "/tmp/cleantake-chat-references.png" });
  const started = page.waitForResponse((response) => response.url().endsWith("/run") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Send to Clippy", exact: true }).click();
  const result = await started;
  assert.equal(result.status(), 202, `${await result.text()} ${JSON.stringify({ sent: result.request().postDataJSON().viewContext?.revision, current: (await state(project)).preview.revision })}`);
  const job = await result.json();
  assert.equal(job.references.length, 5);
  assert.equal(job.references.find((reference) => reference.kind === "annotation").annotation.text, annotation.text);
  assert(job.references.find((reference) => reference.kind === "asset").file.startsWith(project.directory));
  assert(job.references.find((reference) => reference.kind === "version").readOnly);
  await page.locator(".editor-busy").waitFor();
  await page.waitForFunction(() => !document.querySelector(".editor-busy"), null, { timeout: 240000 });
  const finished = await state(project);
  assert.equal(finished.run.status, "completed", finished.run.error);
  assert.equal(finished.preview.elements.find((element) => element.name === "Main title").text, "Mention-powered editing");
  assert((await readFile(source, "utf8")).includes("Mention-powered editing"));
  assert.deepEqual(errors, []);
  console.log("PASS no Assets tab, chat uploads, searchable mentions, keyboard dismissal, validated references, steering references and real annotation-driven edit");
} finally {
  await browser.close();
  await rm(temporary, { recursive: true, force: true });
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
