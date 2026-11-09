import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import path from "node:path";

const require = createRequire(path.join(process.env.REA_ROOT || path.join(homedir(), "Code/rea"), "package.json"));
const { chromium } = require("playwright-core");
const origin = process.env.TEST_ORIGIN || "http://localhost:5292";
const directory = new URL("../../evidence/clone/upload-annotation/", import.meta.url);
const source = await readFile(new URL("../public/demo/gesture.mp4", import.meta.url));
const agent = "OpenAI File Downloader, XaiImageApiFetch/1.0";
const headers = { "User-Agent": agent };
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const browser = await chromium.launch({ executablePath: process.env.CHROME_BINARY || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage({ userAgent: agent, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errors = [];
const stages = [];
page.on("pageerror", error => errors.push(error.message));
await mkdir(directory, { recursive: true });
async function capture(name, expectedInk) {
  if (expectedInk !== undefined) assert.equal(await page.locator(".drawing-layer polyline").count(), expectedInk);
  const media = await page.locator("video.review-media").evaluate(video => ({ time: video.currentTime, duration: video.duration, width: video.videoWidth, height: video.videoHeight, readyState: video.readyState }));
  await page.screenshot({ path: new URL(`${name}.png`, directory).pathname });
  stages.push({ name, screenshot: `${name}.png`, url: page.url(), ...media, ink: await page.locator(".drawing-layer polyline").count() });
}
async function seek(delta) {
  const before = await page.locator("video.review-media").evaluate(video => video.currentTime);
  await page.getByRole("button", { name: "Play", exact: true }).focus();
  const rate = await page.locator(".review").getAttribute("data-frame-rate");
  for (let i = 0; i < Math.abs(delta) * Number(rate) / 10; i++)
    await page.keyboard.press(delta > 0 ? "ArrowRight" : "ArrowLeft");
  await page.waitForFunction(time => Math.abs(document.querySelector("video.review-media").currentTime - time) < 0.02, before + delta);
  await page.waitForFunction(() => !document.querySelector("video.review-media").seeking);
}
try {
  await page.goto(`${origin}/assets`);
  await page.locator('.header-actions .pill-menu > summary').click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "From Device", exact: true }).click();
  await (await chooser).setFiles({ name: "Parity proof - annotation - 2026-11-09.mp4", mimeType: "video/mp4", buffer: source });
  await page.waitForURL(/\/a\//);
  await page.waitForFunction(() => document.querySelector("video.review-media")?.readyState >= 2);
  await page.waitForSelector(".media-processing", { state: "hidden" });
  await capture("01-upload-complete", 0);
  await seek(5);
  const text = "More space on the right at 0:05. Parity test.";
  await page.getByRole("textbox", { name: "Comment Editor", exact: true }).fill(text);
  await page.getByRole("button", { name: "Pen #ff453a", exact: true }).click();
  const box = await page.locator(".media-fit").boundingBox();
  const points = Array.from({ length: 49 }, (_, i) => ({ x: box.x + box.width * (0.74 + 0.16 * Math.cos(i / 48 * Math.PI * 2)), y: box.y + box.height * (0.39 + 0.22 * Math.sin(i / 48 * Math.PI * 2)) }));
  await page.mouse.move(points[0].x, points[0].y);
  await page.mouse.down();
  for (const point of points.slice(1)) await page.mouse.move(point.x, point.y);
  await page.mouse.up();
  await capture("02-drawing-draft-at-5s", 1);
  await page.getByRole("button", { name: "Submit Feedback", exact: true }).click();
  await page.locator(".feedback-card").filter({ hasText: text }).waitFor();
  await page.locator(".feedback-card").filter({ hasText: text }).getByRole("button", { name: "Open", exact: true }).click();
  await page.waitForSelector(".feedback-card.selected");
  await page.waitForFunction(() => document.querySelector("video.review-media")?.readyState >= 2 && !document.querySelector("video.review-media").seeking && document.querySelectorAll(".drawing-layer polyline").length === 1);
  await capture("03-submitted-at-5s", 1);
  await seek(5);
  await capture("04-away-at-10s", 0);
  await page.locator(".feedback-card").getByRole("button", { name: "0:05", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector("video.review-media").seeking && document.querySelectorAll(".drawing-layer polyline").length === 1);
  await capture("05-return-at-5s", 1);
  await page.locator(".feedback-card").getByRole("button", { name: "Open", exact: true }).click();
  await page.waitForSelector(".feedback-card.selected");
  await page.reload();
  await page.waitForFunction(() => document.querySelector("video.review-media")?.readyState >= 2 && document.querySelectorAll(".drawing-layer polyline").length === 1);
  await capture("06-reloaded-at-5s", 1);
  const state = await fetch(`${origin}/api/state`, { headers }).then(response => response.json());
  const asset = state.assets.find(asset => page.url().includes(asset.id));
  const version = state.versions.find(version => asset.versionIds.includes(version.id));
  const feedback = state.feedback.find(feedback => feedback.versionId === version.id && feedback.body.includes("Parity test."));
  assert.equal(feedback.timestamp, 5);
  assert.equal(feedback.strokes.length, 1);
  const returned = Buffer.from(await fetch(origin + version.file.url, { headers }).then(response => response.arrayBuffer()));
  assert.equal(hash(returned), hash(source));
  const rpc = await fetch(`${origin}/mcp`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_annotated_frames", arguments: { feedback_id: feedback.id } } }) }).then(response => response.json());
  const frame = rpc.result.structuredContent.data[0];
  assert.equal(frame.timestamp, 5);
  assert.notEqual(frame.url, frame.clean_url);
  for (const [name, url] of [["agent-annotated", frame.url], ["agent-clean", frame.clean_url]]) await writeFile(new URL(`${name}.png`, directory), Buffer.from(await fetch(url, { headers }).then(response => response.arrayBuffer())));
  assert.deepEqual(errors, []);
  const result = { checkedAt: new Date().toISOString(), origin, source: "public/demo/gesture.mp4", sourceBytes: source.length, sourceSHA256: hash(source), downloadSHA256: hash(returned), assetId: asset.id, versionId: version.id, feedbackId: feedback.id, reviewURL: page.url(), feedbackText: text, stages, browserErrors: errors, originalLiveComparison: "see original-results.json" };
  await writeFile(new URL("local-results.json", directory), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify({ reviewURL: result.reviewURL, screenshots: stages.length, sourceSHA256: result.sourceSHA256, browserErrors: errors }));
} catch (error) {
  await page.screenshot({ path: new URL("failure.png", directory).pathname });
  throw error;
} finally {
  await browser.close();
}
