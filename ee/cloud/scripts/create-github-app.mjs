#!/usr/bin/env node
/**
 * One-click GitHub App + OAuth creator for the remotely-works organization using GitHub's
 * official App Manifest flow. Opens your signed-in browser to confirm creation, then receives
 * the conversion code on localhost and writes GITHUB_APP_ID, GITHUB_CLIENT_ID,
 * GITHUB_CLIENT_SECRET, GITHUB_WEBHOOK_SECRET, and GITHUB_APP_PRIVATE_KEY directly into ee/cloud/.env.
 */
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const cloudDir = fileURLToPath(new URL("..", import.meta.url));
const envPath = path.join(cloudDir, ".env");
const org = process.env.GITHUB_ORG || "remotely-works";
const publicOrigin = (process.env.PUBLIC_ORIGIN || "https://app.cleantake.dev").replace(/\/+$/, "");

function upsertEnv(file, entries) {
  let content = existsSync(file) ? readFileSync(file, "utf8") : "";
  for (const [key, value] of Object.entries(entries)) {
    const serialized = String(value).includes("\n") ? JSON.stringify(String(value)) : String(value);
    const re = new RegExp(`^${key}=.*$`, "m");
    if (re.test(content)) content = content.replace(re, `${key}=${serialized}`);
    else content += (content.endsWith("\n") || !content ? "" : "\n") + `${key}=${serialized}\n`;
  }
  writeFileSync(file, content, { mode: 0o600 });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const port = server.address().port;
  const manifest = {
    name: "CleanTake Cloud",
    url: publicOrigin,
    hook_attributes: { url: `${publicOrigin}/v1/webhooks/github`, active: true },
    redirect_url: `http://127.0.0.1:${port}/callback`,
    callback_urls: [
      `${publicOrigin}/api/auth/github/callback`,
      "http://127.0.0.1:5300/api/auth/github/callback",
    ],
    request_oauth_on_install: true,
    public: false,
    default_permissions: {
      pull_requests: "write",
      contents: "read",
      issues: "read",
      metadata: "read",
    },
    default_events: ["pull_request", "issue_comment"],
  };

  if (req.method === "GET" && url.pathname === "/") {
    const action = `https://github.com/organizations/${encodeURIComponent(org)}/settings/apps/new`;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><html><body style="font-family:system-ui;max-width:520px;margin:64px auto;padding:24px">
      <h2>Create CleanTake Cloud GitHub App</h2>
      <p>Target organization: <strong>${org}</strong><br>Public URL: <code>${publicOrigin}</code></p>
      <form id="f" method="post" action="${action}">
        <input type="hidden" name="manifest" value='${JSON.stringify(manifest).replace(/'/g, "&#39;")}' />
        <button type="submit" style="padding:12px 20px;border-radius:999px;border:0;background:#191918;color:#fff;font-size:15px;cursor:pointer">Create GitHub App on ${org}</button>
      </form>
      <script>document.getElementById('f').submit();</script>
    </body></html>`);
    return;
  }

  if (req.method === "GET" && url.pathname === "/callback") {
    const code = url.searchParams.get("code");
    if (!code) { res.writeHead(400); res.end("Missing code"); return; }
    const conv = await fetch(`https://api.github.com/app-manifests/${encodeURIComponent(code)}/conversions`, {
      method: "POST",
      headers: { Accept: "application/vnd.github+json", "User-Agent": "cleantake-cloud-setup" },
    });
    const data = await conv.json();
    if (!conv.ok || !data.id) {
      res.writeHead(500); res.end(`Manifest conversion failed: ${JSON.stringify(data)}`);
      return;
    }
    upsertEnv(envPath, {
      GITHUB_APP_ID: data.id,
      GITHUB_CLIENT_ID: data.client_id,
      GITHUB_CLIENT_SECRET: data.client_secret,
      GITHUB_WEBHOOK_SECRET: data.webhook_secret,
      GITHUB_APP_PRIVATE_KEY: data.pem,
    });
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><html><body style="font-family:system-ui;max-width:560px;margin:64px auto;padding:24px">
      <h2>Saved CleanTake Cloud GitHub App (${data.slug}, ID ${data.id})</h2>
      <p>Credentials were written securely to <code>ee/cloud/.env</code> (mode 0600).</p>
      <p><a href="${data.html_url}/installations/new" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#191918;color:#fff;text-decoration:none">Install on ${org} repositories →</a></p>
    </body></html>`);
    console.log(JSON.stringify({ ok: true, app_id: data.id, slug: data.slug, install_url: `${data.html_url}/installations/new`, env_file: envPath }, null, 2));
    setTimeout(() => server.close(), 500);
    return;
  }
  res.writeHead(404); res.end("Not found");
});

server.listen(0, "127.0.0.1", () => {
  const startUrl = `http://127.0.0.1:${server.address().port}/`;
  console.log(`Opening GitHub App Manifest creator at ${startUrl}`);
  if (process.platform === "darwin") execFile("open", [startUrl]);
});
