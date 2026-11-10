import puppeteer from "puppeteer-core";
import { existsSync } from "node:fs";
import { mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { meta } from "./storage.mjs";
import { scrubSheet, scrubFrameCount, scrubFrameTime } from "./scrub-sheet.mjs";
let browserPromise;
const jobs = new Map();
export async function thumbnail(project, preview, start, origin, checkpointId = null, exact = false) {
  const file = meta(project, `thumbnails/${checkpointId || preview.revision}-${start}${exact ? "-exact" : ""}.png`);
  if (existsSync(file)) return file;
  if (!jobs.has(file))
    jobs.set(
      file,
      capture(project, preview, start, origin, file, checkpointId, exact).finally(() =>
        jobs.delete(file),
      ),
    );
  return jobs.get(file);
}
export async function versionScrubSheet(project, preview, origin, checkpointId) {
  const file = meta(project, `thumbnails/${checkpointId}-scrub-v1.webp`);
  if (existsSync(file)) return file;
  if (!jobs.has(file)) jobs.set(file, captureSheet(project, preview, origin, file, checkpointId).finally(() => jobs.delete(file)));
  return jobs.get(file);
}
async function previewPage(project, preview, origin, checkpointId) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin))
    throw new Error("Local preview origin required");
  if (!browserPromise) {
    browserPromise = puppeteer.launch({
      executablePath:
        process.env.CHROME_PATH ||
        (process.platform === "darwin"
          ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
          : "/usr/bin/chromium"),
      headless: true,
      args: ["--no-sandbox"],
    }).then((browser) => {
      browser.on("disconnected", () => { browserPromise = null; });
      return browser;
    }).catch((error) => { browserPromise = null; throw error; });
  }
  const browser = await browserPromise;
  const page = await browser.newPage();
  try {
    await page.setUserAgent("OpenAI File Downloader, XaiImageApiFetch/1.0");
    await page.setViewport({
      width: 480,
      height: Math.round((480 * preview.height) / preview.width),
      deviceScaleFactor: 1,
    });
    await page.goto(
      origin +
        "/api/editor/projects/" +
        project.id +
        (checkpointId ? "/preview?checkpoint=" + checkpointId : "/preview?v=" + preview.revision),
      { waitUntil: "load" },
    );
    await page.waitForFunction(() => typeof window.__player?.seek === "function", {
      timeout: 15000,
    });
    return page;
  } catch (error) {
    await page.close();
    throw error;
  }
}
async function capture(project, preview, start, origin, file, checkpointId, exact) {
  const page = await previewPage(project, preview, origin, checkpointId);
  try {
    await page.evaluate((t) => window.__player.seek(t), exact ? start : start + 0.3);
    if (exact) await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await mkdir(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file });
    return file;
  } finally {
    await page.close();
  }
}
async function captureSheet(project, preview, origin, file, checkpointId) {
  const page = await previewPage(project, preview, origin, checkpointId);
  try {
    await page.evaluate(() => document.fonts.ready);
    const frames = [];
    for (let index = 0; index < scrubFrameCount; index++) {
      await page.evaluate(async (time) => {
        window.__player.seek(time);
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const videos = [...document.querySelectorAll("video")].filter((video) => video.getBoundingClientRect().width && video.seeking);
        await Promise.all(videos.map((video) => new Promise((resolve) => {
          const timer = setTimeout(done, 1500);
          function done() { clearTimeout(timer); video.removeEventListener("seeked", done); resolve(); }
          video.addEventListener("seeked", done, { once: true });
        })));
      }, scrubFrameTime(preview.duration, index));
      const input = await sharp(await page.screenshot()).resize(scrubSheet.width, scrubSheet.height, { fit: "contain", background: "#292929" }).png().toBuffer();
      frames.push({ input, left: (index % scrubSheet.columns) * scrubSheet.width, top: Math.floor(index / scrubSheet.columns) * scrubSheet.height });
    }
    const sheet = await sharp({ create: { width: scrubSheet.columns * scrubSheet.width, height: scrubSheet.rows * scrubSheet.height, channels: 3, background: "#292929" } })
      .composite(frames).webp({ quality: 75 }).toBuffer();
    await mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.tmp`;
    await writeFile(temporary, sheet);
    await rename(temporary, file);
    return file;
  } finally {
    await page.close();
  }
}
