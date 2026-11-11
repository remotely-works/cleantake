import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
import { createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, atomic, listProjects, registry, uid, engine } from "../lib/editor/storage.mjs";
import { origin } from "./ui-test.mjs";
const project = await createProject("Subtitle controls");
const source = path.join(project.directory, "index.html");
const run = { id: uid(), status: "working", pid: process.pid };
await acquire(project, run);
try {
  const html = (await readFile(source, "utf8")).replace("font-size:26px", "font-size:32px").replace("tl.to({}, {duration:16},0);", "tl.to('#main-title',{x:80,duration:8,ease:'none'},0);tl.to('#closing-title',{x:80,duration:8,ease:'none'},8);");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=220:duration=16", "-af", "volume=0.5", path.join(project.directory, "assets/test-tone.wav")]);
  await writeFile(source, html.replace('</head>', '<style>#captions{position:absolute;inset:0;pointer-events:none}#captions p{position:absolute;bottom:18%;left:10%;width:80%;text-align:center;color:white;font-size:48px;background:#111;padding:12px}</style></head>').replace('</main>', '<audio id="test-audio" class="clip" src="assets/test-tone.wav" data-start="0" data-duration="16" data-track-index="5"></audio><section id="captions" data-composition-id="captions" data-name="Narration subtitles" data-track-kind="captions" data-track-index="3" data-start="0" data-duration="16"><p id="caption-first" class="clip" data-name="Caption one" data-start="0" data-duration="8" data-track-index="4">Keep the words readable.</p><p id="caption-second" class="clip" data-name="Caption two" data-start="8" data-duration="8" data-track-index="4">Keep the timing intact.</p></section></main>'));
} finally { await release(project, { ...run, status: "completed" }); }
const initial = await state(project);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const options = { encoding: "utf8", env: { ...process.env, DO_NOT_TRACK: "1" }, stdio: ["ignore", "pipe", "pipe"] };
  try { assert.equal(JSON.parse(execFileSync(engine, ["check", project.directory, "--json"], options)).ok, true); }
  catch (error) {
    const report = error.stdout && JSON.parse(error.stdout);
    throw new Error(report ? JSON.stringify(Object.values(report).flatMap((section) => section?.findings || [])) : error.message);
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 },  });
  page.setDefaultTimeout(30000);
  const errors = []; page.on("pageerror", (error) => errors.push(error.message));
  const agentRequests = []; page.on("request", (request) => { if (request.method() === "POST" && request.url().endsWith("/run")) agentRequests.push(request.url()); });
  await page.goto(`${origin}/projects/${project.id}`);
  const frame = page.frameLocator('iframe[title="Live video preview"]');
  await frame.locator("#main-title").waitFor();
  await page.getByRole("navigation", { name: "Editor panels", exact: true }).getByRole("button", { name: "Subtitles", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Subtitles", exact: true });
  assert.equal(initial.preview.subtitles.length, 1);
  assert(!initial.preview.scenes.some((scene) => scene.id === "captions"));
  const toggle = panel.getByRole("checkbox", { name: "Show subtitles", exact: true });
  async function settled(deterministic = false) {
    if (!deterministic) await page.locator(".editor-busy").waitFor();
    await page.waitForFunction(() => !document.querySelector(".editor-busy"), null, { timeout: 240000 });
    const result = await state(project);
    assert.equal(result.run.status, "completed", result.run.error);
    assert.equal(result.run.command, "subtitles");
    assert(result.messages.some((entry) => entry.role === "user" && entry.text?.startsWith("/subtitles")));
    return result;
  }
  assert(await toggle.isChecked());
  const hidden = page.waitForResponse((response) => response.url().endsWith("/command") && response.request().method() === "POST");
  await toggle.click();
  await hidden;
  await settled(true);
  assert(await page.getByRole("textbox", { name: "Message Clippy", exact: true }).isVisible());
  await page.waitForFunction(() => document.querySelector('iframe[title="Live video preview"]')?.contentDocument?.querySelector('#captions')?.hasAttribute('data-hidden'));
  await frame.locator("#captions").waitFor({ state: "hidden" });
  assert.equal(await frame.locator("#subtitle").textContent(), "Select something. Tell Clippy what to change.");
  await page.reload();
  await page.getByRole("navigation", { name: "Editor panels", exact: true }).getByRole("button", { name: "Subtitles", exact: true }).click();
  assert.equal(await toggle.isChecked(), false);
  const shown = page.waitForResponse((response) => response.url().endsWith("/command") && response.request().method() === "POST");
  await toggle.click();
  await shown;
  await settled(true);
  await page.waitForFunction(() => {
    const node = document.querySelector('iframe[title="Live video preview"]')?.contentDocument?.querySelector('#captions');
    return node && !node.hasAttribute('data-hidden') && getComputedStyle(node).visibility !== 'hidden';
  });
  await page.getByRole("navigation", { name: "Editor panels", exact: true }).getByRole("button", { name: "Subtitles", exact: true }).click();
  await page.screenshot({ path: "/tmp/clean-video-subtitles-panel.png" });
  const styled = page.waitForResponse((response) => response.url().endsWith("/command") && response.request().method() === "POST");
  await panel.getByRole("button", { name: "Boxed subtitles", exact: true }).click();
  await styled;
  const result = await settled(true);
  assert.equal(result.preview.subtitles[0].style, "boxed");
  for (const id of ["caption-first", "caption-second"]) {
    const before = initial.preview.elements.find((item) => item.sourceId === id), after = result.preview.elements.find((item) => item.sourceId === id);
    assert.equal(after.text, before.text);
    assert.equal(after.start, before.start);
    assert.equal(after.duration, before.duration);
  }
  assert.equal(result.preview.elements.find((item) => item.name === "Subtitle").text, "Select something. Tell Clippy what to change.");
  assert.equal(result.preview.duration, 16);
  await page.waitForFunction(() => {
    const cue = document.querySelector('iframe[title="Live video preview"]')?.contentDocument?.querySelector('#caption-first');
    return cue && getComputedStyle(cue).backgroundColor === 'rgba(17, 17, 17, 0.8)';
  });
  await page.getByRole("navigation", { name: "Editor panels", exact: true }).getByRole("button", { name: "Subtitles", exact: true }).click();
  assert.equal(await panel.getByRole("button", { name: "Boxed subtitles", exact: true }).getAttribute("aria-pressed"), "true");
  await page.screenshot({ path: "/tmp/clean-video-subtitles-boxed.png" });
  assert.deepEqual(errors, []);
  assert.deepEqual(agentRequests, []);
  const slash = await page.request.post(`${origin}/api/editor/projects/${project.id}/run`, { data: { text: "/subtitles clean", mode: "edit", viewContext: { revision: result.preview.revision } } });
  assert.equal(slash.status(), 200);
  assert.equal((await slash.json()).attempts.length, 1);
  assert.equal((await state(project)).preview.subtitles[0].style, "clean");
  console.log("PASS canonical caption-track detection, source-backed visibility, reload persistence, real style edit, preserved captions/timing and untouched decorative subtitle");
} finally { await browser.close(); await rm(project.directory, { recursive: true, force: true }); await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id)); }
