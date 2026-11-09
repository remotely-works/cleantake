import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createProject } from "../lib/editor/api.mjs";
const origin = "http://127.0.0.1:5292";
const headers = {
  "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0",
  "Content-Type": "application/json",
};
const p = await createProject("Team editing walkthrough");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    userAgent: headers["User-Agent"],
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin + "/projects/" + p.id);
  const frame = page.frameLocator('iframe[title="Live video preview"]');
  await frame.locator("#main-title").waitFor();
  await page.waitForTimeout(1000);
  await frame.locator("#main-title").click();
  await page.waitForTimeout(200);
  assert(
    (
      await page.locator(".editor-composer .context-chip").textContent()
    ).includes("Main title"),
  );
  await page.getByRole("button", { name: "Feedback (0)" }).click();
  await page.getByLabel("Write feedback").fill("Make this title clearer.");
  await page.getByRole("button", { name: "Add comment", exact: true }).click();
  await page.waitForTimeout(1600);
  assert(
    (await page.locator(".editor-messages").textContent()).includes(
      "Make this title clearer.",
    ),
  );
  await page.getByRole("button", { name: "✦ Try a fix" }).click();
  assert.equal(
    await page.getByLabel("Message CleanTake").inputValue(),
    "Make this title clearer.",
  );
  await page
    .getByLabel("Message CleanTake")
    .fill(
      'Replace the selected main title text with "Made together, live." Keep all other content and timing unchanged.',
    );
  await page
    .getByRole("button", { name: "Send to CleanTake", exact: true })
    .click();
  await page.locator(".editor-busy").waitFor();
  assert(
    await page.getByRole("button", { name: "Share", exact: true }).isDisabled(),
  );
  const blocked = await fetch(
    origin + "/api/editor/projects/" + p.id + "/comments",
    {
      method: "POST",
      headers,
      body: JSON.stringify({ text: "competing write" }),
    },
  );
  assert.equal(blocked.status, 423);
  await page.screenshot({ path: "/tmp/cleantake-editor-working.png" });
  await page.waitForFunction(() => !document.querySelector(".editor-busy"), {
    timeout: 180000,
  });
  await page.waitForTimeout(1800);
  const result = await (
    await fetch(origin + "/api/editor/projects/" + p.id, { headers })
  ).json();
  assert.equal(result.run.status, "completed", result.run.error);
  assert(
    result.preview.elements.some((e) => e.text === "Made together, live."),
  );
  await page.screenshot({ path: "/tmp/cleantake-editor-completed.png" });
  await page.getByRole("button", { name: "Version history" }).click();
  assert(
    await page.getByRole("heading", { name: "Version history" }).isVisible(),
  );
  await page
    .locator(".editor-history button")
    .filter({ hasText: "Compare" })
    .last()
    .click();
  await page
    .frameLocator('iframe[title="Before version"]')
    .locator("#main-title")
    .waitFor();
  await page.getByRole("button", { name: "Close comparison" }).click();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Create review link" }).click();
  const link = await page.getByLabel("Review link").inputValue();
  assert(link.includes("/review/"));
  await page.locator(".editor-modal header button").click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(1200);
  assert(
    (await page.locator(".editor-playback span").textContent()) !==
      "00:00.0 / 00:16.0",
  );
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({
    path: "/tmp/cleantake-editor-mobile.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        passed:
          "selection, feedback, real CleanTake edit, live preview, busy locks, history, comparison, sharing, playback, mobile layout",
        projectId: p.id,
        url: origin + "/projects/" + p.id,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
