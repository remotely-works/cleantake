import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:5292";
const evidence = new URL("../../evidence/clone/", import.meta.url);
const headers = {
  "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0",
};
async function api(path, method = "GET", body) {
  const response = await fetch(origin + path, {
    method,
    headers:
      body instanceof FormData
        ? headers
        : { ...headers, "Content-Type": "application/json" },
    body:
      body instanceof FormData
        ? body
        : body === undefined
          ? undefined
          : JSON.stringify(body),
  });
  assert(response.ok, `${method} ${path}: ${await response.clone().text()}`);
  return response.json();
}
const fixture = new FormData();
fixture.append(
  "file",
  new Blob(
    [await readFile(new URL("../public/demo/gesture.mp4", import.meta.url))],
    { type: "video/mp4" },
  ),
  "review-ui-regression.mp4",
);
const uploaded = await api("/api/upload", "POST", fixture);
const actions = JSON.parse(
  await readFile(
    new URL("../../evidence/clone/recording-scenario.json", import.meta.url),
    "utf8",
  ),
).actions;
const scenario = {
  browser: {
    mode: "launch",
    executable_path:
      "/Users/jcarbs/Code/flask_do/evidence/clone/rea-chrome-synthetic",
    headless: true,
  },
  start_url: { url: `${origin}/a/${uploaded.asset.id}` },
  environment: {
    viewport: { width: 1280, height: 800, device_scale_factor: 1 },
  },
  actions,
  capture: {
    after_each_step: ["accessibility", "url"],
    at_end: ["dom", "accessibility", "screenshot", "url"],
    events: ["console"],
  },
};
const prefix = "qa-review-ui-recording";
const scenarioPath = new URL(`${prefix}-scenario.json`, evidence);
const resultPath = new URL(`${prefix}-result.json`, evidence);
await writeFile(scenarioPath, JSON.stringify(scenario, null, 2) + "\n");
try {
  const { stdout } = await promisify(execFile)(
    "/Users/jcarbs/.npm/_npx/ef8b185be06dfeb4/node_modules/node/bin/node",
    [
      "/Users/jcarbs/Code/rea/scripts/rea.mjs",
      "capture-browser-scenario",
      fileURLToPath(scenarioPath),
      "--json",
    ],
    { maxBuffer: 32 * 1024 * 1024 },
  );
  await writeFile(resultPath, stdout);
  const parsed = JSON.parse(stdout);
  const result = (parsed.records?.[0] || parsed).normalized_result;
  assert(
    result.steps.every((step) => step.status === "completed"),
    JSON.stringify(
      result.steps
        .filter((step) => step.status !== "completed")
        .map((step) => ({
          id: step.step_id,
          status: step.status,
          error: step.error,
        })),
    ),
  );
  const errors = result.events.items.filter(
    (event) => event.level === "error" || event.kind === "page_error",
  );
  assert.equal(errors.length, 0, JSON.stringify(errors));
  const state = await api("/api/state");
  const feedback = state.feedback.find(
    (value) => value.versionId === uploaded.version.id && !value.replyTo,
  );
  assert(feedback?.recording?.url);
  assert(feedback.body.trim().length > 10);
  assert(feedback.transcript.trim().length > 0);
  assert(feedback.segments?.length);
  assert(feedback.recording.mime.startsWith("audio/"));
  const firstLine = feedback.body
    .split("\n")
    .find((line) => line.trim())
    .replace(/^[-*#]+\s*/, "");
  assert(
    result.steps.at(-1).artifacts.accessibility.value.text.includes(firstLine),
  );
  const checks = [
    "Microphone control starts recording",
    "Stop uploads captured audio",
    "Whisper transcript reaches rich editor",
    "Recording and organized text submit together",
    "No browser console errors",
  ];
  await writeFile(
    new URL("review-ui-recording-results.json", evidence),
    JSON.stringify(
      {
        origin,
        checkedAt: new Date().toISOString(),
        steps: result.steps.length,
        checks,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `${checks.length} review UI checks passed; ${result.steps.length} REA steps`,
  );
} catch (error) {
  if (error.stdout) await writeFile(resultPath, error.stdout);
  throw error;
} finally {
  const state = await api("/api/state");
  for (const feedback of state.feedback
    .filter((value) => value.versionId === uploaded.version.id)
    .sort((a, b) => Number(Boolean(b.replyTo)) - Number(Boolean(a.replyTo))))
    await api(`/api/feedback/${feedback.id}`, "DELETE");
  await api(`/api/assets/${uploaded.asset.id}`, "DELETE");
}
