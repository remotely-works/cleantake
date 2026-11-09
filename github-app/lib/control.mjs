import { createServer } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { activity, chatgptStatus, connection, environment, operator, profile, requireOperator, root } from "./runtime.mjs";

export async function startControl({ port = 8790, jobs = async () => [], submit, runnerStatus = () => ({ running: false }) } = {}) {
  const origin = `http://127.0.0.1:${port}`;
  const csrf = randomBytes(32).toString("hex");
  let login = { phase: "idle", url: null, error: null };
  let loginChild;
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, origin);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    const json = (value, status = 200) => { response.writeHead(status, { "Content-Type": "application/json" }); response.end(JSON.stringify(value)); };
    try {
      if (request.headers.host !== `127.0.0.1:${port}`) return json({ error: "Use the 127.0.0.1 control-page URL." }, 403);
      if (request.method === "POST") {
        const supplied = Buffer.from(request.headers["x-cleantake-session"] ?? "");
        const expected = Buffer.from(csrf);
        if (request.headers.origin !== origin || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return json({ error: "Reload this local control page and try again." }, 403);
        await requireOperator();
      }
      if (url.pathname === "/" && request.method === "GET") {
        const html = (await readFile(new URL("../web/index.html", import.meta.url), "utf8")).replace("__SESSION__", csrf);
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return response.end(html);
      }
      const assets = {
        "/control.js": [new URL("../web/control.js", import.meta.url), "text/javascript"],
        "/control.css": [new URL("../web/control.css", import.meta.url), "text/css"],
        "/icon.svg": [join(root, "assets/app-icons/play.svg"), "image/svg+xml"],
      };
      if (request.method === "GET" && assets[url.pathname]) {
        const [path, type] = assets[url.pathname];
        response.writeHead(200, { "Content-Type": type });
        return response.end(await readFile(path));
      }
      if (url.pathname === "/api/status" && request.method === "GET") {
        const [auth, connected] = await Promise.all([chatgptStatus(), connection()]);
        return json({ operator: { name: operator.name, githubLogin: operator.githubLogin }, auth, profile, repositories: operator.repositories, storageConfigured: Boolean(connected?.supabaseUrl), runner: runnerStatus(), login, canSubmit: Boolean(submit) });
      }
      if (url.pathname === "/api/jobs" && request.method === "GET") return json(await jobs());
      if (url.pathname === "/api/login" && request.method === "POST") {
        if (process.env.CODEX_BRIDGE_URL || process.env.CODEX_BRIDGE_TOKEN || process.env.CLEANTAKE_PLANNER_URL || process.env.CLEANTAKE_PLANNER_TOKEN) return json({ error: "ChatGPT is managed on the private bridge machine. No app sign-in is needed." }, 409);
        if (runnerStatus().running || activity.production) return json({ error: "Wait for the production job to finish before reconnecting ChatGPT." }, 409);
        activity.login = true;
        if (loginChild) {
          const previous = loginChild;
          loginChild = null;
          await new Promise(resolve => { previous.once("close", resolve); previous.kill(); });
        }
        login = { phase: "starting", url: null, error: null };
        const child = spawn("codex", ["login"], { env: await environment(), stdio: ["ignore", "pipe", "pipe"] });
        loginChild = child;
        const observe = chunk => {
          if (loginChild !== child) return;
          const match = chunk.toString().match(/https:\/\/auth\.openai\.com\/[^\s]+/);
          if (match) login = { phase: "awaiting-sign-in", url: match[0], error: null };
        };
        child.stdout.on("data", observe);
        child.stderr.on("data", observe);
        child.on("error", () => { if (loginChild !== child) return; loginChild = null; activity.login = false; login = { phase: "error", url: null, error: "Codex could not start. Check its installation." }; });
        child.on("close", async code => {
          if (loginChild !== child) return;
          loginChild = null;
          activity.login = false;
          const auth = await chatgptStatus().catch(() => ({ connected: false }));
          login = { phase: code === 0 && auth.connected ? "connected" : "error", url: null, error: code === 0 && auth.connected ? null : "Sign-in did not complete. Try again in the browser." };
        });
        return json(login, 202);
      }
      if (url.pathname === "/api/jobs" && request.method === "POST") {
        if (!submit) return json({ error: "The video pipeline is not connected yet." }, 503);
        let body = "";
        for await (const chunk of request) { body += chunk; if (body.length > 2048) return json({ error: "Request too large." }, 413); }
        const input = JSON.parse(body);
        return json(await submit(input.repository, input.number), 202);
      }
      return json({ error: "Not found." }, 404);
    } catch (error) { return json({ error: error.message }, 500); }
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve); });
  console.log(`Cleantake control page: ${origin}`);
  return { server, close: () => { loginChild?.kill(); server.close(); } };
}
