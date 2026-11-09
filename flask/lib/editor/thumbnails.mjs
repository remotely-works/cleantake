import puppeteer from "puppeteer-core";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { meta } from "./storage.mjs";
let browser;
const jobs = new Map();
export async function thumbnail(project, preview, start, origin, checkpointId = null) {
  const file = meta(project, `thumbnails/${checkpointId || preview.revision}-${start}.png`);
  if (existsSync(file)) return file;
  if (!jobs.has(file))
    jobs.set(
      file,
      capture(project, preview, start, origin, file, checkpointId).finally(() =>
        jobs.delete(file),
      ),
    );
  return jobs.get(file);
}
async function capture(project, preview, start, origin, file, checkpointId) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin))
    throw new Error("Local preview origin required");
  if (!browser?.connected) {
    browser = await puppeteer.launch({
      executablePath:
        process.env.CHROME_PATH ||
        (process.platform === "darwin"
          ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
          : "/usr/bin/chromium"),
      headless: true,
      args: ["--no-sandbox"],
    });
  }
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
    await page.evaluate((t) => window.__player.seek(t), start + 0.3);
    await mkdir(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file });
    return file;
  } finally {
    await page.close();
  }
}
