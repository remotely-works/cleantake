#!/usr/bin/env node
/**
 * Stateless CleanTake Cloud Worker (Nanoframes render/audit + headless FigCraft conversion).
 * Endpoints:
 *   GET  /health
 *   POST /render            { job_id, bundle, scale, callback_url }
 *   POST /map               { job_id, repository, branch, github_token, api_url, api_token, model, deadline_minutes, base, pr }
 * Jobs run in the background; GET /health reports how many are still running.
 */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { runMapJob } from "./map.mjs";

const execFileAsync = promisify(execFile);
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const nfCli = process.env.NANOFRAMES_CLI || path.join(repoRoot, "plugin/skills/cleantake/node_modules/nanoframes/cli.mjs");
const port = Number(process.env.PORT || 5310);
let busy = 0;

/** Run a job after the HTTP response, counting it as busy until it settles or its deadline passes. */
function background(label, minutes, task) {
  busy += 1;
  let timer;
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} exceeded ${minutes} minutes`)), minutes * 60000); });
  Promise.race([task(), deadline])
    .catch((error) => console.error(`${label} failed:`, error.message))
    .finally(() => { clearTimeout(timer); busy -= 1; });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

function authorized(req) {
  if (!process.env.WORKER_SECRET) return true;
  return req.headers.authorization === `Bearer ${process.env.WORKER_SECRET}`;
}

async function runNanoframesRender({ bundle, scale = 1 }) {
  const work = await mkdtemp(path.join(tmpdir(), "cleantake-worker-"));
  try {
    for (const [relative, entry] of Object.entries(bundle.files || {})) {
      if (relative.includes("..") || path.isAbsolute(relative)) throw new Error(`Unsafe bundle path: ${relative}`);
      const target = path.join(work, relative);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, Buffer.from(entry.content_base64, "base64"));
    }
    const outMp4 = path.join(work, "render.mp4");
    const env = { ...process.env, DO_NOT_TRACK: "1" };
    await execFileAsync(process.execPath, [nfCli, "check", path.join(work, "film.mjs"), "--json"], { env });
    await execFileAsync(process.execPath, [nfCli, "render", path.join(work, "film.mjs"), "--scale", String(scale), "--out", outMp4], { env, timeout: 600000 });
    await execFileAsync(process.execPath, [nfCli, "audit", outMp4, "--film", path.join(work, "film.mjs"), "--out", path.join(work, "audit")], { env });
    const { stdout: probeOut } = await execFileAsync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", outMp4,
    ]);
    const parsed = JSON.parse(probeOut);
    const v = parsed.streams.find((s) => s.codec_type === "video");
    return {
      video_base64: (await readFile(outMp4)).toString("base64"),
      duration_seconds: Number(parsed.format.duration),
      width: Number(v.width),
      height: Number(v.height),
      audit: { ok: true },
    };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

const server = http.createServer(async (req, res) => {
  const reply = (status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.method === "GET" && req.url === "/health") return reply(200, { ok: true, engine: "nanoframes", busy });
  if (!authorized(req)) return reply(401, { error: "Unauthorized" });
  try {
    if (req.method === "POST" && req.url === "/render") {
      const body = await readJson(req);
      background(`render ${body.job_id}`, 30, async () => {
        const rendered = await runNanoframesRender({ bundle: body.bundle, scale: body.scale || 1 });
        if (body.callback_url) {
          await fetch(body.callback_url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(process.env.WORKER_SECRET ? { Authorization: `Bearer ${process.env.WORKER_SECRET}` } : {}),
            },
            body: JSON.stringify(rendered),
          });
        }
      });
      return reply(202, { accepted: true, job_id: body.job_id });
    }
    if (req.method === "POST" && req.url === "/map") {
      const body = await readJson(req);
      for (const key of ["job_id", "repository", "branch", "github_token", "api_url", "api_token", "model", "base", "pr"]) {
        if (!body[key]) return reply(400, { error: `${key} is required` });
      }
      if (!Array.isArray(body.base.screens) || !body.base.screens.length) return reply(400, { error: "base.screens must list at least one screen" });
      background(`map ${body.job_id}`, Number(body.deadline_minutes) || 40, () => runMapJob(body));
      return reply(202, { accepted: true, job_id: body.job_id });
    }
    return reply(404, { error: "Not found" });
  } catch (error) {
    return reply(500, { error: error.message });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`cleantake-cloud worker listening on :${port}`);
});
