import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { atomic, listProjects, registry } from "../lib/editor/storage.mjs";
import { cancelRun } from "../lib/editor/runs.mjs";
const project = await createProject("Clippy layer operations");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1512, height: 1100 }, userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0" });
  page.setDefaultTimeout(30000);
  await page.goto(`http://127.0.0.1:5292/projects/${project.id}`);
  await page.getByRole("button", { name: "Ask Clippy for a new layer", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Message Clippy", exact: true });
  assert.equal(await input.inputValue(), "Add a new layer for ");
  const source = () => readFile(path.join(project.directory, "index.html"), "utf8");
  async function turn(text) {
    await input.fill(text);
    const request = page.waitForResponse((response) => response.url().endsWith("/run") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Send to Clippy", exact: true }).click();
    const response = await request;
    assert.equal(response.status(), 202);
    const run = await response.json();
    await page.waitForFunction(async ({ projectId, runId }) => {
      const state = await fetch(`/api/editor/projects/${projectId}`).then((response) => response.json());
      return state.run?.id === runId && ["completed", "failed", "cancelled", "awaiting_input"].includes(state.run.status);
    }, { projectId: project.id, runId: run.id }, { timeout: 240000, polling: 500 });
    await page.waitForFunction(() => !document.querySelector(".editor-busy"), null, { timeout: 30000 });
    const data = await state(project);
    assert.equal(data.run.status, "completed", data.run.error || JSON.stringify(data.messages.at(-1)));
    assert(!data.preview.error, data.preview.error);
    return data;
  }
  let data = await turn('Create a new independent text layer in the opening scene. Use id="agent-layer", data-name="Accent", and the text "Support". It should appear at global 0–8 seconds, left 120px, top 750px, font size 32px. Use a new unused track index. Keep all existing content, styling, animations and duration unchanged.');
  const created = data.preview.elements.find((element) => element.sourceId === "agent-layer");
  assert(created && created.layerType === "text", JSON.stringify({ elements: data.preview.elements, reply: data.messages.filter((entry) => entry.role === "assistant").at(-1), source: await source() }));
  assert(!data.preview.elements.some((element) => element.sourceId !== "agent-layer" && element.track === created.track));
  console.log("PASS Clippy creates a real typed layer on a new track");
  data = await turn('Edit only the Accent layer (id agent-layer): change its text to "Teamwork" and hide the layer reversibly in preview and export. Keep its content in source, same position, timing and track.');
  let text = await source();
  assert.match(text, /Teamwork/);
  const node = page.frameLocator('iframe[title="Live video preview"]').locator("#agent-layer");
  await node.waitFor({ state: "attached" });
  assert(await node.evaluate((element) => Boolean(element.closest("[data-hidden]"))));
  assert.equal(data.preview.elements.find((element) => element.sourceId === "agent-layer").track, created.track);
  console.log("PASS Clippy edits and reversibly hides the layer using native data-hidden");
  await turn('Show the Accent layer (id agent-layer) again by removing its hidden state. Preserve Teamwork, its track, position, timing, all other content and duration.');
  await node.waitFor({ state: "visible" });
  assert.equal(await node.textContent(), "Teamwork");
  assert(!await node.evaluate((element) => Boolean(element.closest("[data-hidden]"))));
  console.log("PASS Clippy shows the same layer again");
  data = await turn('Delete only the Accent layer (id agent-layer) and its own animation references, if any. Preserve all other layers, scenes, timing and the 16-second total duration.');
  assert(!data.preview.elements.some((element) => element.sourceId === "agent-layer"));
  assert.equal(data.preview.duration, 16);
  assert(data.preview.elements.some((element) => element.sourceId === "main-title"));
  assert(!/agent-layer/.test(await source()));
  console.log("PASS Clippy deletes the layer while preserving the film and reviewable checkpoints");
} finally {
  const data = await state(project);
  if (data.busy) await cancelRun(project);
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
