import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import path from "node:path";

const require = createRequire(path.join(process.env.REA_ROOT || path.join(homedir(), "Code/rea"), "package.json"));
const { chromium } = require("playwright-core");
const directory = new URL("../../evidence/clone/upload-annotation/", import.meta.url);
const proof = JSON.parse(await readFile(new URL("local-results.json", directory), "utf8"));
const destination = new URL("shared-local/", directory);
const base = `${proof.origin}/a/${proof.assetId}?review=1`;
const feedbackURL = `${base}&comment=${proof.feedbackId}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BINARY || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage({ userAgent: "OpenAI File Downloader, XaiImageApiFetch/1.0", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const stages = [];
await mkdir(destination, { recursive: true });
async function ready(ink) {
  await page.waitForFunction(count => document.querySelector("video.review-media")?.readyState >= 2 && !document.querySelector("video.review-media").seeking && document.querySelectorAll(".drawing-layer polyline").length === count, ink);
}
async function capture(name, ink) {
  await ready(ink);
  const state = await page.evaluate(() => ({ url: location.href, time: document.querySelector("video.review-media").currentTime, mediaRect: document.querySelector(".media-fit").getBoundingClientRect().toJSON(), feedbackPresent: document.body.innerText.includes("More space on the right at 0:05. Parity test.") }));
  if (name !== "01-upload-complete") assert(state.feedbackPresent);
  await page.screenshot({ path: new URL(name + ".png", destination).pathname });
  stages.push({ name, ...state, visibleStrokes: ink });
}
async function stepFive(direction) {
  await page.getByRole("button", { name: "Play", exact: true }).focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press(direction === 1 ? "ArrowRight" : "ArrowLeft");
}
try {
  await page.goto(base);
  await capture("01-upload-complete", 0);
  await page.goto(feedbackURL);
  await page.waitForSelector(".feedback-card.selected");
  await capture("03-submitted-at-5s", 1);
  await stepFive(1);
  await page.waitForFunction(() => !location.search.includes("comment="));
  await capture("04-away-at-10s", 0);
  await stepFive(-1);
  await capture("05-return-at-5s", 1);
  await page.goto(feedbackURL);
  await page.reload();
  await page.waitForSelector(".feedback-card.selected");
  await capture("06-reloaded-at-5s", 1);
  assert.deepEqual(stages.map(stage => stage.time), [0, 5, 10, 5, 5]);
  await writeFile(new URL("results.json", destination), JSON.stringify({ checkedAt: new Date().toISOString(), viewport: { width: 1280, height: 800, deviceScaleFactor: 2 }, stages }, null, 2) + "\n");
  console.log("Five shared-review screenshots captured at 1280 × 800, DPR 2");
} finally {
  await browser.close();
}
