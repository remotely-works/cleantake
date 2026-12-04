import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, realpath, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".next", ".svelte-kit", "out", "coverage", "vendor", ".turbo", ".cache", "Pods", "DerivedData", ".venv", "venv", "__pycache__", "target"]);
const ASSET_TYPES = {
  ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2",
  ".ttf": "font/ttf", ".otf": "font/otf",
};
const FONT_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);
const READ_CHUNK = 24_000;
const READ_BUDGET = 300_000;
const MAX_TURNS = 20;
const SCREEN_ID = /^[a-z0-9][a-z0-9-]{1,47}$/;
const DEFAULT_DEVICE = { kind: "mac", width: 1280, height: 800, cornerRadius: 14 };

const SYSTEM_PROMPT = `You keep a product storyboard in sync with a real repository after a pull request merges.
Each storyboard screen is a self-contained HTML reconstruction of one real product screen.

Work like a careful engineer:
1. Read the merged change and the current code with list_files, search and read_file. Find what changed on each listed screen: copy, layout, components, design tokens, states.
2. For every listed screen call write_screen with its updated HTML, keeping its id. Start from the previous HTML when it is given and change only what the code changed. When no previous HTML is given, reconstruct the screen from the code.
   - Use the repository's real colours, spacing, radii, fonts and copy. Copy exact CSS custom properties and class styles into a <style> block.
   - Reference repository files (CSS, fonts, SVG logos, images) with absolute URLs of the form /repo/<path-from-repo-root>. They are served read-only. Google Fonts URLs also work. Nothing else loads.
   - JavaScript is disabled. Render the state statically with realistic data taken from fixtures, seeds, tests, docs or README, never lorem ipsum.
   - The viewport is exactly the device width x height in CSS pixels; fill it. Do not draw a device frame or browser chrome.
   - Keep data-anchor="short-name" on the 1-4 elements a video would point at or zoom into.
3. Call finish once every listed screen is written. Never invent features.
Budget: about ${MAX_TURNS} tool turns and ${Math.round(READ_BUDGET / 1000)} KB of file reads. Read selectively.`;

const TOOLS = [
  {
    type: "function",
    function: {
      name: "list_files",
      description: "List files under a repository directory, skipping dependencies and build output.",
      parameters: { type: "object", properties: { path: { type: "string", description: "Directory relative to the repo root; default '.'" }, depth: { type: "integer", minimum: 1, maximum: 6 } } },
    },
  },
  {
    type: "function",
    function: {
      name: "read_file",
      description: `Read a text file relative to the repo root, ${READ_CHUNK} characters at a time.`,
      parameters: { type: "object", properties: { path: { type: "string" }, offset: { type: "integer", minimum: 0 } }, required: ["path"] },
    },
  },
  {
    type: "function",
    function: {
      name: "search",
      description: "Search tracked files with a regular expression (git grep -E). Returns matching lines with file and line number.",
      parameters: { type: "object", properties: { pattern: { type: "string" }, path: { type: "string", description: "Optional directory to limit the search" } }, required: ["pattern"] },
    },
  },
  {
    type: "function",
    function: {
      name: "write_screen",
      description: "Save the updated HTML reconstruction of one listed screen. Calling again with the same id replaces it.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          flow: { type: "string" },
          route: { type: "string", description: "Repository path of the screen's main source file, e.g. src/routes/+page.svelte" },
          components: { type: "array", items: { type: "string" }, description: "Real component names used on the screen, as named in the code" },
          html: { type: "string" },
        },
        required: ["id", "title", "flow", "route", "html"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finish",
      description: "Finish after every listed screen is written.",
      parameters: { type: "object", properties: {} },
    },
  },
];

function redact(text, secrets) {
  let out = String(text ?? "");
  for (const secret of secrets) if (secret) out = out.split(secret).join("***");
  return out;
}

/** Resolve a repository-relative path, refusing anything that escapes the checkout (including symlinks). */
export async function insideRepo(root, relative) {
  const candidate = path.resolve(root, String(relative || ".").replace(/^\/+/, ""));
  if (candidate !== root && !candidate.startsWith(root + path.sep)) throw new Error(`Path escapes the repository: ${relative}`);
  const real = await realpath(candidate);
  if (real !== root && !real.startsWith(root + path.sep)) throw new Error(`Path escapes the repository: ${relative}`);
  return real;
}

async function listFiles(root, dir = ".", depth = 3) {
  const start = await insideRepo(root, dir);
  const lines = [];
  async function walk(current, level) {
    if (lines.length >= 500) return;
    const entries = (await readdir(current, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (lines.length >= 500) return;
      if (SKIP_DIRS.has(entry.name) || entry.name === ".DS_Store") continue;
      const full = path.join(current, entry.name);
      const rel = path.relative(root, full);
      if (entry.isDirectory()) {
        lines.push(`${rel}/`);
        if (level < depth) await walk(full, level + 1);
      } else if (entry.isFile()) {
        lines.push(rel);
      }
    }
  }
  await walk(start, 1);
  return lines.length ? lines.join("\n") + (lines.length >= 500 ? "\n… truncated at 500 entries" : "") : "(empty)";
}

async function searchRepo(root, pattern, dir) {
  const args = ["grep", "-n", "-I", "-E", "--max-count=5", "-e", String(pattern)];
  if (dir) args.push("--", path.relative(root, await insideRepo(root, dir)) || ".");
  const res = await execFileAsync("git", args, { cwd: root, maxBuffer: 8 * 1024 * 1024 }).catch((e) => e);
  const output = res.stdout || "";
  if (!output && res.code === 1) return "No matches.";
  if (!output && res instanceof Error) return `Search failed: ${String(res.stderr || res.message).slice(0, 300)}`;
  return output.length > 12_000 ? output.slice(0, 12_000) + "\n… truncated" : output;
}

/** Mark the newest non-assistant message as a prompt-cache breakpoint so each turn reuses the prior prefix. */
function withCacheBreakpoint(messages) {
  const lastIdx = messages.findLastIndex((m) => m.role !== "assistant");
  return messages.map((m, i) => {
    if (i !== lastIdx && m.role !== "system") return m;
    const text = typeof m.content === "string" ? m.content : null;
    if (text === null) return m;
    return { ...m, content: [{ type: "text", text, cache_control: { type: "ephemeral" } }] };
  });
}

/** Describe the merged PR and the screens to rebuild as the agent's first user message. */
export function refreshTask({ repository, base, pr }) {
  const files = pr.files.join("\n") + (pr.total_files > pr.files.length ? `\n… and ${pr.total_files - pr.files.length} more files` : "");
  const device = base.device || DEFAULT_DEVICE;
  const screens = base.screens.map((screen) => [
    `## ${screen.id} — ${screen.title}`,
    `Flow: ${screen.flow}`,
    `Route: ${screen.route || "unknown"}`,
    `Components: ${(screen.components || []).join(", ") || "none listed"}`,
    screen.html ? `Previous HTML:\n${screen.html}` : "No previous HTML; reconstruct this screen from the code.",
  ].join("\n"));
  return [
    `${repository} merged PR #${pr.number}: ${pr.title}`,
    `Device viewport: ${device.width}x${device.height} CSS pixels.`,
    `Changed files:\n${files}`,
    `Update these ${base.screens.length} screen(s):\n\n${screens.join("\n\n")}`,
  ].join("\n\n");
}

/**
 * Run the tool-using agent that rebuilds the listed storyboard screens against a checked-out repository.
 *
 * `chat(body)` sends one chat-completions request and returns the response JSON. Only ids in `screenIds`
 * can be written. Returns the written screens, each with its HTML reconstruction, ordered by id.
 */
export async function runMappingAgent({ root, task, screenIds, chat, model, maxTurns = MAX_TURNS, log = () => {} }) {
  const allowed = new Set(screenIds);
  const screens = new Map();
  let finished = false;
  let readBytes = 0;
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: task },
  ];
  const missing = () => [...allowed].filter((id) => !screens.has(id));

  const tools = {
    list_files: async ({ path: dir = ".", depth = 3 }) => listFiles(root, dir, Math.min(Math.max(Number(depth) || 3, 1), 6)),
    read_file: async ({ path: file, offset = 0 }) => {
      if (readBytes >= READ_BUDGET) return "Read budget exhausted. Write the screens now with what you know.";
      const full = await insideRepo(root, file);
      if ((await stat(full)).size > 2_000_000) return "File is larger than 2 MB; search it instead.";
      const text = await readFile(full, "utf8");
      const start = Math.max(Number(offset) || 0, 0);
      const chunk = text.slice(start, start + READ_CHUNK);
      readBytes += chunk.length;
      const more = start + READ_CHUNK < text.length ? `\n… ${text.length - start - READ_CHUNK} more characters; call again with offset ${start + READ_CHUNK}` : "";
      return chunk + more;
    },
    search: async ({ pattern, path: dir }) => searchRepo(root, pattern, dir),
    write_screen: async ({ id, title, flow, route, components = [], html }) => {
      if (!SCREEN_ID.test(String(id)) || !allowed.has(id)) return `Rejected: id must be one of ${[...allowed].join(", ")}.`;
      if (typeof html !== "string" || html.length < 200) return "Rejected: html is empty.";
      if (html.length > 250_000) return "Rejected: html exceeds 250 KB.";
      screens.set(id, { id, title: String(title), flow: String(flow), route: String(route || ""), components: Array.isArray(components) ? components.map(String) : [], html });
      const left = missing();
      return `Saved ${id}.${left.length ? ` Still to write: ${left.join(", ")}.` : " All listed screens are written; call finish."}`;
    },
    finish: async () => {
      const left = missing();
      if (left.length) return `Rejected: still to write ${left.join(", ")}.`;
      finished = true;
      return "Finished.";
    },
  };

  for (let turn = 0; turn < maxTurns && !finished; turn++) {
    const response = await chat({ model, messages: withCacheBreakpoint(messages), tools: TOOLS, tool_choice: "auto", max_tokens: 16000 });
    const message = response?.choices?.[0]?.message;
    if (!message) throw new Error(`Planner returned no message: ${JSON.stringify(response).slice(0, 300)}`);
    messages.push({ role: "assistant", content: message.content || "", ...(message.tool_calls?.length ? { tool_calls: message.tool_calls } : {}) });
    if (!message.tool_calls?.length) {
      const left = missing();
      messages.push({ role: "user", content: left.length ? `Use the tools and write_screen for: ${left.join(", ")}.` : "Call finish now." });
      continue;
    }
    for (const call of message.tool_calls) {
      let result;
      try {
        const handler = tools[call.function?.name];
        if (!handler) throw new Error(`Unknown tool ${call.function?.name}`);
        result = await handler(JSON.parse(call.function.arguments || "{}"));
      } catch (error) {
        result = `Error: ${error.message}`;
      }
      log(`${call.function?.name} → ${String(result).split("\n")[0].slice(0, 120)}`);
      messages.push({ role: "tool", tool_call_id: call.id, content: String(result) });
    }
    if (!finished && turn === maxTurns - 3) {
      messages.push({ role: "user", content: "Two turns left. Write any missing screens and call finish." });
    }
  }

  if (!screens.size) throw new Error("The refresh agent did not write any screens.");
  return [...screens.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function loadChromium() {
  const nanoframesCli = process.env.NANOFRAMES_CLI || path.resolve(import.meta.dirname, "../../../plugin/skills/cleantake/node_modules/nanoframes/cli.mjs");
  return createRequire(nanoframesCli)("playwright-core").chromium;
}

/**
 * Render each screen's HTML at 2x density with scripts blocked, serving `/repo/<path>` from the checkout.
 *
 * Returns `[{ id, png, anchors }]` with anchors normalised to 0..1 of the viewport.
 */
export async function renderScreens({ root, device, screens }) {
  const chromium = loadChromium();
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  try {
    const context = await browser.newContext({ viewport: { width: device.width, height: device.height }, deviceScaleFactor: 2 });
    const htmlById = new Map(screens.map((s) => [s.id, s.html]));
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (FONT_HOSTS.has(url.hostname)) return route.continue();
      if (url.hostname !== "repo.local") return route.abort();
      const pathname = decodeURIComponent(url.pathname);
      const screenMatch = pathname.match(/^\/__screens\/([a-z0-9-]+)\.html$/);
      if (screenMatch && htmlById.has(screenMatch[1])) {
        return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", headers: { "Content-Security-Policy": "script-src 'none'" }, body: htmlById.get(screenMatch[1]) });
      }
      const type = ASSET_TYPES[path.extname(pathname).toLowerCase()];
      if (!pathname.startsWith("/repo/") || !type) return route.abort();
      try {
        const file = await insideRepo(root, pathname.slice("/repo/".length));
        return route.fulfill({ status: 200, contentType: type, body: await readFile(file) });
      } catch {
        return route.fulfill({ status: 404, body: "" });
      }
    });
    const rendered = [];
    for (const screen of screens) {
      const page = await context.newPage();
      await page.goto(`http://repo.local/__screens/${screen.id}.html`, { waitUntil: "load", timeout: 30000 });
      await page.evaluate(() => document.fonts.ready).catch(() => {});
      const anchors = await page.evaluate(() => {
        const out = {};
        const vw = window.innerWidth, vh = window.innerHeight;
        for (const el of document.querySelectorAll("[data-anchor]")) {
          const r = el.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) continue;
          const round = (n) => Math.round(n * 10000) / 10000;
          out[el.getAttribute("data-anchor")] = {
            x: round(r.left / vw), y: round(r.top / vh), w: round(r.width / vw), h: round(r.height / vh),
            radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
          };
        }
        return out;
      });
      const png = await page.screenshot({ type: "png" });
      await page.close();
      rendered.push({ id: screen.id, png, anchors });
    }
    return rendered;
  } finally {
    await browser.close();
  }
}

/**
 * Run one refresh job end to end: clone, rebuild the listed screens, render and upload them, and report.
 *
 * Every failure is reported to the completion callback with secrets redacted.
 */
export async function runMapJob(job, { fetchImpl = fetch, log = console.log } = {}) {
  const secrets = [job.github_token, job.api_token];
  const api = job.api_url.replace(/\/+$/, "");
  const workerAuth = process.env.WORKER_SECRET ? { Authorization: `Bearer ${process.env.WORKER_SECRET}` } : {};
  const complete = (body) => fetchImpl(`${api}/v1/storyboard-maps/${job.job_id}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...workerAuth },
    body: JSON.stringify(body),
  });
  const work = await mkdtemp(path.join(tmpdir(), "cleantake-map-"));
  let commitSha = null;
  try {
    const checkout = path.join(work, "repo");
    const remote = `https://x-access-token:${job.github_token}@github.com/${job.repository}.git`;
    await execFileAsync("git", ["clone", "--depth", "1", "--single-branch", "--branch", job.branch, remote, checkout], { timeout: 300000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
    await execFileAsync("git", ["-C", checkout, "remote", "remove", "origin"]);
    commitSha = (await execFileAsync("git", ["-C", checkout, "rev-parse", "HEAD"])).stdout.trim();
    const root = await realpath(checkout);

    const chat = async (body) => {
      const res = await fetchImpl(`${api}/v1/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${job.api_token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Planner request failed (${res.status}): ${data.error || "unknown error"}`);
      return data;
    };
    const device = job.base.device?.width && job.base.device?.height ? job.base.device : DEFAULT_DEVICE;
    const screens = await runMappingAgent({
      root,
      task: refreshTask({ repository: job.repository, base: job.base, pr: job.pr }),
      screenIds: job.base.screens.map((s) => s.id),
      chat,
      model: job.model,
      log: (line) => log(`[${job.job_id}] ${line}`),
    });
    const rendered = await renderScreens({ root, device, screens });

    const upload = async (filename, contentType, body) => {
      const res = await fetchImpl(`${api}/v1/storyboard-maps/${job.job_id}/captures?filename=${encodeURIComponent(filename)}`, {
        method: "POST",
        headers: { "Content-Type": contentType, ...workerAuth },
        body,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Upload of ${filename} failed (${res.status}): ${data.error || "unknown error"}`);
      return data.sha256;
    };
    const captures = [];
    for (const shot of rendered) {
      const html = screens.find((s) => s.id === shot.id).html;
      captures.push({
        id: shot.id,
        filename: `${shot.id}.png`,
        sha256: await upload(`${shot.id}.png`, "image/png", shot.png),
        source_sha256: await upload(`${shot.id}.html`, "text/html", Buffer.from(html, "utf8")),
        ...(Object.keys(shot.anchors).length ? { anchors: shot.anchors } : {}),
      });
    }
    const res = await complete({ screens: screens.map(({ html: _html, ...screen }) => screen), captures, commit_sha: commitSha });
    if (!res.ok) throw new Error(`Completion callback failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    log(`[${job.job_id}] refreshed ${captures.length} screens of ${job.repository}@${commitSha.slice(0, 8)}`);
  } catch (error) {
    const message = redact(error.stderr || error.message, secrets).slice(0, 1000);
    log(`[${job.job_id}] failed: ${message}`);
    await complete({ error: message, commit_sha: commitSha }).catch(() => {});
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
