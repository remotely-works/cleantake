import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { rm } from "node:fs/promises";
import path from "node:path";
import { atomic, listProjects, registry } from "../lib/editor/storage.mjs";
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
  await page.getByRole("button", { name: "Add Main title to context", exact: true }).waitFor();
  await page.getByRole("button", { name: "Add Main title to context", exact: true }).click();
  assert((await page.getByLabel("Message Clippy").inputValue()).includes("Main title"));
  await page.getByRole("button", { name: "Feedback (0)" }).click();
  await page.getByRole("textbox", { name: "Comment Editor", exact: true }).fill("Make this title clearer.");
  await page.getByRole("button", { name: "Submit Feedback", exact: true }).click();
  await page.waitForTimeout(1600);
  assert(
    (await page.locator(".editor-messages").textContent()).includes(
      "Make this title clearer.",
    ),
  );
  await page.getByRole("button", { name: "Try a fix", exact: true }).click();
  assert((await page.getByLabel("Message Clippy").inputValue()).includes("Make this title clearer."));
  await page
    .getByLabel("Message Clippy")
    .fill(
      (await page.getByLabel("Message Clippy").inputValue()) + ' Replace the main title text with "Made together, live." Keep all other content and timing unchanged.',
    );
  await page
    .getByRole("button", { name: "Send to Clippy", exact: true })
    .click();
  await page.locator(".editor-busy").waitFor();
  assert(
    await page.getByRole("button", { name: "Ask Clippy for a new layer", exact: true }).isDisabled(),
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
  await page.waitForFunction(() => !document.querySelector(".editor-busy"), null, { timeout: 240000 });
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
    await page.getByRole("heading", { name: "Versions" }).isVisible(),
  );
  await page.getByLabel("Version 1 options", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Compare in chat", exact: true }).click();
  await page.getByRole("region", { name: "Version comparison", exact: true }).waitFor();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Create review link" }).click();
  const link = await page.getByLabel("Review link").inputValue();
  assert(link.includes("/review/"));
  await page.getByRole("button", { name: "Clippy", exact: true }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(1200);
  assert(
    (await page.getByLabel("Current video time", { exact: true }).getAttribute("data-seconds")) !== "0",
  );
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        passed:
          "selection, feedback, real Clippy edit, live preview, busy locks, history, comparison, sharing, playback",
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
  await rm(p.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== p.id));
}
