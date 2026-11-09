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
const mobile = process.env.TEST_VIEWPORT === "mobile";
const actions = [];
function step(id, action, selector, extra = {}) {
  actions.push({
    step_id: id,
    action,
    timeout_ms: 10000,
    ...(selector ? { locator: { kind: "css", selector } } : {}),
    ...extra,
  });
}
function wait(id, selector) {
  step(id, "wait_for", selector, { state: "visible", timeout_ms: 10000 });
}
const editor = '.floating-composer [aria-label="Comment Editor"]';
wait("ready", mobile ? '[aria-label="Type Feedback"]' : editor);
step("focus", "click", mobile ? '[aria-label="Type Feedback"]' : editor);
wait(
  mobile ? "focused_mobile_editor" : "focused_compact",
  ".composer.active:not(.has-draft)",
);
step("draft", "fill", editor, {
  value: { source: "literal", value: "Composer regression draft" },
});
step("select_all", "press", editor, { key: "Meta+a" });
step("bold", "press", editor, { key: "Meta+b" });
step("collapse_selection", "press", editor, { key: "ArrowRight" });
wait("formatted", ".composer .tiptap strong");
if (!mobile) {
  step("expand", "click", '[aria-label="Expand Feedback Editor"]');
  wait("docked", ".composer.docked .tiptap strong");
  step("collapse", "click", '[aria-label="Back to Feedback"]');
  wait("draft_preserved", ".floating-composer:not(.docked) .tiptap strong");
}
step("commands", "click", '.floating-composer [aria-label="Open Add Menu"]');
wait("command_menu", '[aria-label="Command Menu"]');
step("label", "click", '.editor-suggestions button:has-text("Important")');
wait("label_selected", '.composer-labels .label:has-text("Important")');
step("blocks", "click", '.floating-composer [aria-label="Open Add Menu"]');
step("heading_option", "press", editor, { key: "ArrowDown" });
step("list_option", "press", editor, { key: "ArrowDown" });
step("apply_list", "press", editor, { key: "Enter" });
wait("list_applied", ".composer .tiptap ul li");
if (mobile) {
  step(
    "anchor_options",
    "click",
    '.composer-author summary[title="Feedback Timestamp"]',
  );
  step(
    "general_anchor",
    "click",
    '.composer-author [role="menuitem"]:has-text("General Comment")',
  );
} else {
  step(
    "general_anchor",
    "click",
    '.anchor-segments button:has-text("General")',
  );
}
step("submit", "click", '.floating-composer [aria-label="Submit Feedback"]');
wait("saved_feedback", ".feedback-card .markdown strong");
step("reply", "click", '.feedback-actions button:has-text("Reply")');
wait("reply_editor", '[aria-label="Reply Editor"]');
step("reply_text", "fill", '[aria-label="Reply Editor"]', {
  value: { source: "literal", value: "Reply regression proof" },
});
step("send_reply", "press", '[aria-label="Reply Editor"]', {
  key: "Meta+Enter",
});
wait("saved_reply", '.reply-card:has-text("Reply regression proof")');
step("reload", "goto", null, {
  destination: { url: `${origin}/a/${uploaded.asset.id}` },
  wait_until: "load",
  timeout_ms: 20000,
});
wait("reloaded", mobile ? '[aria-label="Type Feedback"]' : editor);
if (!mobile) step("open_feedback", "click", '[aria-label="Show Feedback"]');
wait(
  "persisted_feedback",
  '.feedback-card:has-text("Composer regression draft")',
);
wait("persisted_reply", '.reply-card:has-text("Reply regression proof")');
const scenario = {
  browser: {
    mode: "launch",
    executable_path: "/Users/jcarbs/Code/flask_do/evidence/rea-chrome",
    headless: true,
  },
  start_url: { url: `${origin}/a/${uploaded.asset.id}` },
  environment: {
    viewport: {
      width: mobile ? 390 : 1280,
      height: mobile ? 844 : 800,
      device_scale_factor: 1,
    },
  },
  actions,
  capture: {
    after_each_step: ["accessibility", "url"],
    at_end: ["dom", "accessibility", "screenshot", "url"],
    events: ["console"],
  },
};
const prefix = mobile ? "qa-review-ui-mobile" : "qa-review-ui";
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
  assert(feedback?.body.includes("**Composer regression draft**"));
  assert(feedback.body.startsWith("- "), feedback.body);
  assert.equal(feedback.anchor, "general");
  assert(
    feedback.tags.includes(
      state.labels.find((value) => value.name === "Important").id,
    ),
  );
  assert(
    state.feedback.some(
      (value) =>
        value.replyTo === feedback.id &&
        value.body === "Reply regression proof",
    ),
  );
  const checks = [
    mobile ? "Mobile record and text layout" : "Compact focused editor",
    "Rich text keyboard formatting",
    ...(mobile ? [] : ["Dock and undock preserve draft"]),
    "Slash menu keyboard commands",
    "Label selection",
    "General anchor",
    "Feedback submission",
    "Reply keyboard submission",
    "Feedback and reply survive reload",
    "No browser console errors",
  ];
  await writeFile(
    new URL(
      mobile ? "review-ui-mobile-results.json" : "review-ui-results.json",
      evidence,
    ),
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
