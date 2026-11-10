import assert from "node:assert/strict";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { api, createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, atomic, listProjects, registry, meta, uid } from "../lib/editor/storage.mjs";
import { renameLayer } from "../lib/editor/layer-names.mjs";
import { resolveReferences } from "../lib/editor/references.mjs";
import { commentReference } from "../lib/editor/comment-reference.mjs";

const project = await createProject("Comment context test");
await renameLayer(project, { id: "1:text", name: "Headline" });
await renameLayer(project, { id: "2:text", name: "Tagline" });
const initial = await state(project);
const source = await readFile(path.join(project.directory, "index.html"), "utf8");
const setup = { id: uid(), pid: process.pid, status: "working" };
await acquire(project, setup);
try {
  const audio = Buffer.alloc(1644);
  audio.write("RIFF"); audio.writeUInt32LE(1636, 4); audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16); audio.writeUInt16LE(1, 20); audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(8000, 24); audio.writeUInt32LE(16000, 28); audio.writeUInt16LE(2, 32); audio.writeUInt16LE(16, 34);
  audio.write("data", 36); audio.writeUInt32LE(1600, 40);
  await mkdir(meta(project, "recordings"), { recursive: true });
  await writeFile(meta(project, "recordings/comment.wav"), audio);
} finally { await release(project, { ...setup, status: "completed" }); }
const send = async (body) => {
  const response = await api(new Request(`http://127.0.0.1:5292/api/editor/projects/${project.id}/comments`, {
    method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" }, body: JSON.stringify(body),
  }));
  assert.equal(response.status, 201);
  return response.json();
};
const layer = initial.preview.elements.find((entry) => entry.name === "Closing title");
const comment = await send({ author: "Maya Chen", text: "Give this closing title more space.", anchor: "range", tags: ["graphics"],
  selection: { id: layer.id, kind: "layer", sceneId: "closing", name: "Closing title", time: 9.5, end: 12 },
  strokes: [{ color: "#f00", points: [{ x: .2, y: .3 }, { x: .4, y: .3 }] }],
  drawing: { time: 9.5, sceneName: "Closing", sceneId: "closing", revision: initial.preview.revision, width: 1920, height: 1080 },
  transcript: "Give this closing title more space.", recording: "comment.wav", recordingDuration: .1,
});
const reply = await send({ author: "Leo Martin", text: "Keep the subtitle position unchanged.", replyTo: comment.id });
const reference = commentReference(comment);
const [resolved] = await resolveReferences(project, [reference]);
assert.equal(resolved.annotation.selection.time, 9.5);
assert.equal(resolved.annotation.selection.end, 12);
assert.deepEqual(resolved.annotation.tags, ["graphics"]);
assert.deepEqual(resolved.annotation.strokes, comment.strokes);
assert.equal(resolved.annotation.drawing.time, 9.5);
assert.equal(resolved.annotation.transcript, comment.transcript);
assert.equal(resolved.revision, initial.preview.revision);
assert.equal(resolved.recordingFile, meta(project, "recordings/comment.wav"));
assert.equal(resolved.thread.find((entry) => entry.id === reply.id).text, reply.text);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 }, userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let request;
  await page.route(`**/api/editor/projects/${project.id}/run`, async (route) => {
    request = route.request().postDataJSON();
    await route.fulfill({ status: 400, json: { error: "Captured request without editing the video" } });
  });
  await page.goto(`http://127.0.0.1:5292/projects/${project.id}`);
  await page.frameLocator('iframe[title="Live video preview"]').locator("#main-title").waitFor();
  await page.getByRole("button", { name: "Feedback (1)", exact: true }).click();
  await page.getByRole("button", { name: "Try a fix", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Message Clippy", exact: true });
  assert((await input.inputValue()).includes(reference.token));
  await page.getByRole("button", { name: `Remove reference: ${reference.label}`, exact: true }).waitFor();
  assert(reference.label.includes("0:09.5–0:12"));
  assert.equal(await page.getByText("Replying to feedback", { exact: false }).count(), 0);
  const ruler = await page.getByLabel("Select a video time range", { exact: true }).boundingBox();
  await page.mouse.click(ruler.x + 1, ruler.y + ruler.height / 2);
  const sent = page.waitForResponse((response) => response.url().endsWith("/run"));
  await page.getByRole("button", { name: "Send to Clippy", exact: true }).click();
  assert.equal((await sent).status(), 400);
  assert.equal(request.selection.time, 9.5);
  assert.equal(request.selection.end, 12);
  assert.equal(request.selection.id, layer.id);
  assert.equal(request.replyTo, comment.id);
  assert.equal(request.references[0].id, comment.id);
  assert.deepEqual(request.strokes, comment.strokes);
  await page.getByRole("button", { name: "Remove reference: " + reference.label, exact: true }).click();
  await input.fill("How could I solve this?");
  await page.getByRole("button", { name: "Feedback (1)", exact: true }).click();
  await page.getByRole("button", { name: "Add to chat", exact: true }).click();
  assert((await input.inputValue()).startsWith("How could I solve this?"));
  assert((await input.inputValue()).includes(reference.token));
  await page.getByRole("button", { name: "Remove reference: " + reference.label, exact: true }).click();
  await input.fill("@");
  await page.getByRole("option", { name: "Comments", exact: true }).click();
  await page.getByRole("option", { name: "Comments: " + reference.label, exact: true }).click();
  assert((await input.inputValue()).includes(reference.token));
  assert.equal(await readFile(path.join(project.directory, "index.html"), "utf8"), source);
  assert.deepEqual(errors, []);
  console.log("PASS comment context retains source, scene/layer, exact time range, labels, drawing, voice and replies; Try a fix ignores unrelated playhead; direct Add to chat and @Comments tagging preserve drafts");
} finally {
  await browser.close();
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((entry) => entry.id !== project.id));
}
