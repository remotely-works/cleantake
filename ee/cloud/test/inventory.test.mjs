import assert from "node:assert/strict";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import test from "node:test";

process.env.NANOFRAMES_CLI ||= fileURLToPath(new URL("../../../node_modules/nanoframes/cli.mjs", import.meta.url));
const { captureInventory, discoveredPattern, markLoginWalls, matchRoute, routesFromPaths } = await import("../worker/inventory.mjs");

test("routes come from SvelteKit and Next.js files with groups removed and params named", () => {
  const routes = routesFromPaths([
    "apps/web/src/routes/+page.svelte",
    "apps/web/src/routes/(focus)/welcome/start/+page.svelte",
    "apps/web/src/routes/r/[repo]/playbook/suggestions/[id=uuid]/+page.svelte",
    "apps/live/src/routes/r/[...repo]/+page.svelte",
    "ee/cloud/app/[org]/storyboards/[id]/page.tsx",
    "ee/cloud/app/(marketing)/@modal/pricing/page.tsx",
    "site/pages/index.tsx",
    "site/pages/_app.tsx",
    "site/pages/api/health.ts",
    "site/pages/docs/[[...slug]].tsx",
    "node_modules/x/src/routes/+page.svelte",
    "apps/web/src/routes/+layout.svelte",
  ]);
  assert.deepEqual(routes.map((r) => `${r.app} ${r.framework} ${r.pattern}`), [
    "apps/live sveltekit /r/*repo",
    "apps/web sveltekit /",
    "apps/web sveltekit /r/:repo/playbook/suggestions/:id",
    "apps/web sveltekit /welcome/start",
    "ee/cloud next-app /:org/storyboards/:id",
    "ee/cloud next-app /pricing",
    "site next-pages /",
    "site next-pages /docs/*slug?",
  ]);
});

test("URLs match the most specific route, and unknown paths generalise ids", () => {
  const patterns = ["/", "/:org", "/:org/storyboards/:id", "/settings", "/r/*repo", "/docs/*slug?"];
  assert.equal(matchRoute(patterns, "/settings"), "/settings");
  assert.equal(matchRoute(patterns, "/acme"), "/:org");
  assert.equal(matchRoute(patterns, "/acme/storyboards/sb_1"), "/:org/storyboards/:id");
  assert.equal(matchRoute(patterns, "/r/a/b/c"), "/r/*repo");
  assert.equal(matchRoute(patterns, "/docs"), "/docs/*slug?");
  assert.equal(matchRoute(patterns, "/acme/missing/x"), null);
  assert.equal(discoveredPattern("/candidates/12345/notes/3f2c9a1b7e"), "/candidates/:id/notes/:id");
});

test("several routes sharing one redirect are behind a login, and so are their children", () => {
  const screens = markLoginWalls([
    { pattern: "/", status: "redirect", landed: "/welcome" },
    { pattern: "/lists", status: "redirect", landed: "/welcome" },
    { pattern: "/lists/:id", status: "needs-example" },
    { pattern: "/old", status: "redirect", landed: "/new" },
    { pattern: "/welcome", status: "captured" },
  ]);
  assert.deepEqual(screens.map((s) => s.status), ["login", "login", "login", "redirect", "captured"]);
});

test("capture visits the app, follows links to fill in params, records flow, and stops at the login wall", async () => {
  const page = (title, body) => `<!doctype html><title>${title}</title><body style="font-family:sans-serif"><h1>${title}</h1>${body}</body>`;
  const visited = [];
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, "http://x");
    visited.push(pathname);
    const html = (status, body) => { res.writeHead(status, { "content-type": "text/html" }); res.end(body); };
    if (pathname === "/") return html(200, page("Home", '<a href="/projects">Projects</a> <a href="/logout">Log out</a> <a href="/api/data">API</a>'));
    if (pathname === "/projects") return html(200, page("Projects", '<a href="/projects/42">Apollo</a>'));
    if (pathname === "/projects/42") return html(200, page("Apollo", '<a href="/projects">Back</a>'));
    if (pathname === "/settings" || pathname === "/billing") { res.writeHead(302, { location: "/login" }); return res.end(); }
    if (pathname === "/login") return html(200, page("Log in", '<input type="email"><input type="password">'));
    res.writeHead(404, { "content-type": "application/json" });
    res.end("{}");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const routes = ["/", "/projects", "/projects/:id", "/settings", "/billing", "/login"].map((pattern) => ({ pattern, file: `src/routes${pattern}/+page.svelte` }));
    const result = await captureInventory({ baseUrl, routes, device: { width: 800, height: 500 } });
    const byPattern = Object.fromEntries(result.screens.map((s) => [s.pattern, s]));

    assert.equal(byPattern["/projects/:id"].status, "captured");
    assert.equal(byPattern["/projects/:id"].url, "/projects/42");
    assert.equal(byPattern["/projects/:id"].title, "Apollo");
    assert.equal(byPattern["/settings"].status, "login");
    assert.equal(byPattern["/billing"].landed, "/login");
    assert.equal(byPattern["/login"].status, "captured");
    assert.equal(byPattern["/projects"].png.readUInt32BE(16), 1600, "captured at 2x");
    assert.ok(result.edges.some(([from, to]) => from === "/" && to === "/projects"));
    assert.ok(result.edges.some(([from, to]) => from === "/projects" && to === "/projects/:id"));
    assert.ok(!visited.includes("/logout"), "never follows logout");
    assert.ok(!visited.includes("/api/data"), "skips API paths");
  } finally {
    server.close();
  }
});
