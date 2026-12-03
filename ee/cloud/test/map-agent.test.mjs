import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

process.env.NANOFRAMES_CLI ||= fileURLToPath(new URL("../../../node_modules/nanoframes/cli.mjs", import.meta.url));
const { insideRepo, refreshTask, renderScreens, runMappingAgent } = await import("../worker/map.mjs");

function fixtureRepo() {
  const outside = mkdtempSync(path.join(tmpdir(), "cleantake-outside-"));
  writeFileSync(path.join(outside, "secret.txt"), "do not read");
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "cleantake-map-fixture-")));
  mkdirSync(path.join(root, "src/routes"), { recursive: true });
  mkdirSync(path.join(root, "node_modules/junk"), { recursive: true });
  writeFileSync(path.join(root, "README.md"), "# Readiness\nScore your team in five minutes.");
  writeFileSync(path.join(root, "src/routes/+page.svelte"), "<h1>Start your assessment</h1>");
  writeFileSync(path.join(root, "src/tokens.css"), ":root { --brand: rgb(228, 242, 34); }");
  symlinkSync(path.join(outside, "secret.txt"), path.join(root, "leak.txt"));
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "README.md", "src"], { cwd: root });
  return { root, cleanup: () => { rmSync(root, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); } };
}

const call = (id, name, args) => ({ id, type: "function", function: { name, arguments: JSON.stringify(args) } });
const SCREEN_HTML = `<!doctype html><html><head><link rel="stylesheet" href="/repo/src/tokens.css"><style>
body{margin:0;font-family:sans-serif} .cta{margin:120px 80px;padding:18px 28px;border-radius:12px;background:var(--brand);display:inline-block}
</style><script>document.body.innerHTML = "scripts must not run";</script></head>
<body><h1 style="margin:80px">Start your assessment</h1><a class="cta" data-anchor="start">Start</a></body></html>`;

test("refresh task lists the PR, viewport, and previous HTML of each screen", () => {
  const task = refreshTask({
    repository: "remotely-works/readiness",
    base: { device: { width: 1280, height: 800 }, screens: [
      { id: "01-start", title: "1. Start", flow: "Starts.", route: "src/routes/+page.svelte", components: ["Hero"], html: "<html>old</html>" },
      { id: "02-score", title: "2. Score", flow: "Scores.", route: "", components: [] },
    ] },
    pr: { number: 7, title: "New hero", files: ["src/routes/+page.svelte"], total_files: 3 },
  });
  assert.match(task, /merged PR #7: New hero/);
  assert.match(task, /1280x800 CSS pixels/);
  assert.match(task, /… and 2 more files/);
  assert.match(task, /Previous HTML:\n<html>old<\/html>/);
  assert.match(task, /## 02-score — 2\. Score[\s\S]*No previous HTML/);
});

test("refresh agent explores with sandboxed tools and writes only the listed screens", async () => {
  const { root, cleanup } = fixtureRepo();
  try {
    const script = [
      [call("c1", "list_files", { path: ".", depth: 3 }), call("c2", "read_file", { path: "leak.txt" }), call("c3", "search", { pattern: "assessment" })],
      [call("c4", "finish", {}), call("c5", "write_screen", { id: "02-new", title: "x", flow: "x", route: "x", html: SCREEN_HTML })],
      [call("c6", "write_screen", { id: "01-start", title: "1. Start", flow: "The visitor starts an assessment.", route: "src/routes/+page.svelte", components: ["Hero"], html: SCREEN_HTML })],
      [call("c7", "finish", {})],
    ];
    const requests = [];
    const chat = async (body) => {
      requests.push(body);
      return { choices: [{ message: { content: "", tool_calls: script[requests.length - 1] } }] };
    };
    const screens = await runMappingAgent({ root, task: "Update 01-start.", screenIds: ["01-start"], chat, model: "test-model" });

    assert.equal(requests.length, 4);
    assert.equal(requests[0].model, "test-model");
    assert.ok(requests[0].tools.some((t) => t.function.name === "write_screen"));
    const results = (i) => requests[i].messages.filter((m) => m.role === "tool").map((m) => (typeof m.content === "string" ? m.content : m.content[0].text));
    assert.match(results(1)[0], /src\/routes\/\+page\.svelte/);
    assert.doesNotMatch(results(1)[0], /node_modules/);
    assert.match(results(1)[1], /escapes the repository/);
    assert.match(results(1)[2], /src\/routes\/\+page\.svelte:1:/);
    assert.match(results(2)[3], /still to write 01-start/);
    assert.match(results(2)[4], /must be one of 01-start/);
    assert.equal(requests[1].messages.at(-1).content[0].cache_control.type, "ephemeral");

    assert.deepEqual(screens.map((s) => s.id), ["01-start"]);
    assert.equal(screens[0].html, SCREEN_HTML);

    const [shot] = await renderScreens({ root, device: { width: 1280, height: 800 }, screens });
    assert.equal(shot.png.readUInt32BE(16), 2560, "captured at 2x width");
    assert.equal(shot.png.readUInt32BE(20), 1600, "captured at 2x height");
    assert.equal(shot.anchors.start.radius, 12);
    assert.ok(shot.anchors.start.x > 0.05 && shot.anchors.start.x < 0.1);
  } finally {
    cleanup();
  }
});

test("insideRepo rejects traversal and symlink escapes", async () => {
  const { root, cleanup } = fixtureRepo();
  try {
    assert.equal(await insideRepo(root, "/src/tokens.css"), path.join(root, "src/tokens.css"));
    await assert.rejects(insideRepo(root, "../etc/passwd"), /escapes/);
    await assert.rejects(insideRepo(root, "leak.txt"), /escapes/);
  } finally {
    cleanup();
  }
});
