import { loadChromium } from "./map.mjs";

const PAGE_FILES = [
  { framework: "sveltekit", pattern: /^(?<root>(?:.*\/)?)src\/routes\/(?<route>(?:.*\/)?)\+page\.svelte$/ },
  { framework: "next-app", pattern: /^(?<root>(?:.*\/)?)(?:src\/)?app\/(?<route>(?:.*\/)?)page\.(?:tsx|jsx|ts|js|mdx)$/ },
  { framework: "next-pages", pattern: /^(?<root>(?:.*\/)?)(?:src\/)?pages\/(?<route>.+)\.(?:tsx|jsx)$/ },
];
const IGNORED_PATHS = /(^|\/)(node_modules|\.svelte-kit|\.next|dist|build|test|tests|__tests__|fixtures|e2e)\//;
const AUTH_PATH = /(^|\/)(log-?in|sign-?in|sign-?up|auth|sso|oauth|access|no-access)(\/|$)/i;
const UNSAFE_PATH = /(^|\/)(log-?out|sign-?out|delete|remove|destroy|unsubscribe|revoke)(\/|$)/i;
const VISITED = new Set(["captured", "login", "redirect", "error"]);
const NOT_A_SCREEN = /^\/(api|v\d+|_next|_app|static|assets)(\/|$)|\.(?!html?$)[a-z0-9]{2,5}$/i;
const OPAQUE_SEGMENT = /^(\d+|[0-9a-f]{8,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[A-Za-z0-9_-]{20,})$/i;

function segmentToPattern(segment, framework) {
  if (framework === "sveltekit" || framework === "next-app") {
    if (/^\(.*\)$/.test(segment) || segment.startsWith("@")) return null;
  }
  const optionalCatchAll = segment.match(/^\[\[\.\.\.(\w+)(?:=\w+)?\]\]$/);
  if (optionalCatchAll) return `*${optionalCatchAll[1]}?`;
  const catchAll = segment.match(/^\[\.\.\.(\w+)(?:=\w+)?\]$/);
  if (catchAll) return `*${catchAll[1]}`;
  const optional = segment.match(/^\[\[(\w+)(?:=\w+)?\]\]$/);
  if (optional) return `:${optional[1]}?`;
  const param = segment.match(/^\[(\w+)(?:=\w+)?\]$/);
  if (param) return `:${param[1]}`;
  return segment;
}

/**
 * List the screens a repository defines from its file paths, using SvelteKit and Next.js routing conventions.
 *
 * Returns `[{ app, framework, pattern, file }]`, where `app` is the directory that owns the routes and `pattern`
 * uses `:param`, `:param?`, and `*rest` segments with route groups removed.
 */
export function routesFromPaths(paths) {
  const routes = new Map();
  for (const file of paths) {
    if (IGNORED_PATHS.test(file)) continue;
    for (const { framework, pattern } of PAGE_FILES) {
      const match = file.match(pattern);
      if (!match) continue;
      let segments = match.groups.route.split("/").filter(Boolean);
      if (framework === "next-pages") {
        if (/^(_app|_document|_error|api)$/.test(segments[0])) break;
        if (segments.at(-1) === "index") segments = segments.slice(0, -1);
      }
      if (framework === "next-app" && segments.some((s) => s.startsWith("_"))) break;
      const parts = segments.map((s) => segmentToPattern(s, framework)).filter((s) => s !== null);
      const app = match.groups.root.replace(/\/$/, "") || ".";
      const routePattern = "/" + parts.join("/");
      routes.set(`${app}\u0000${routePattern}`, { app, framework, pattern: routePattern, file });
      break;
    }
  }
  return [...routes.values()].sort((a, b) => a.app.localeCompare(b.app) || a.pattern.localeCompare(b.pattern));
}

function patternScore(pattern) {
  return pattern.split("/").filter(Boolean).reduce((score, s) => score + (s.startsWith("*") ? 0 : s.startsWith(":") ? 1 : 3), 0);
}

function patternMatches(pattern, pathname) {
  const want = pattern.split("/").filter(Boolean);
  const have = pathname.split("/").filter(Boolean);
  let i = 0;
  for (const segment of want) {
    if (segment.startsWith("*")) return segment.endsWith("?") || i < have.length;
    if (segment.endsWith("?") && segment.startsWith(":")) {
      if (i < have.length) i += 1;
      continue;
    }
    if (i >= have.length) return false;
    if (!segment.startsWith(":") && segment !== decodeURIComponent(have[i])) return false;
    i += 1;
  }
  return i === have.length;
}

/**
 * Find the most specific route pattern that matches a URL path, or null when none does.
 */
export function matchRoute(patterns, pathname) {
  let best = null;
  for (const pattern of patterns) {
    if (patternMatches(pattern, pathname) && (best === null || patternScore(pattern) > patternScore(best))) best = pattern;
  }
  return best;
}

/**
 * Turn a URL path that no known route matches into a pattern by replacing ids, hashes, and tokens with `:id`.
 */
export function discoveredPattern(pathname) {
  const parts = pathname.split("/").filter(Boolean).map((s) => (OPAQUE_SEGMENT.test(decodeURIComponent(s)) ? ":id" : s));
  return "/" + parts.join("/");
}

function hasParams(pattern) {
  return /(^|\/)[:*]/.test(pattern);
}

function slug(pattern) {
  return pattern === "/" ? "root" : pattern.replace(/^\//, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
}

async function signIn(page, { url, username, password }, log) {
  await page.goto(url, { waitUntil: "load", timeout: 30000 });
  const user = page.locator('input[type=email]:visible, input[name*=user i]:visible, input[name*=email i]:visible, input[autocomplete=username]:visible, input[type=text]:visible').first();
  await user.fill(username);
  const secret = page.locator("input[type=password]:visible").first();
  if (!(await secret.count())) {
    await user.press("Enter");
    await secret.waitFor({ state: "visible", timeout: 15000 });
  }
  await secret.fill(password);
  await secret.press("Enter");
  await page.waitForURL((current) => current.href !== url, { timeout: 30000 }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  if (await page.locator("input[type=password]:visible").count()) throw new Error("Sign-in did not leave the login form; check the username and password.");
  log(`signed in, now at ${new URL(page.url()).pathname}`);
}

/**
 * Open a visible browser at the app so a person can sign in with any method (SSO, emailed code, 2FA), then
 * return the Playwright storage state once the page shows one of `protectedPatterns` (screens a logged-out
 * crawl found behind the login), or, without them, any app page off the sign-in screens.
 */
export async function recordLogin({ baseUrl, protectedPatterns = [], timeoutMinutes = 10, log = () => {} }) {
  const origin = new URL(baseUrl).origin;
  const chromium = loadChromium();
  const browser = await chromium.launch({ headless: false, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }) });
  try {
    const context = await browser.newContext({ viewport: null });
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: "load", timeout: 30000 });
    log(`Sign in to ${origin} in the browser window. Waiting up to ${timeoutMinutes} minutes.`);
    const deadline = Date.now() + timeoutMinutes * 60_000;
    let signedInSince = 0;
    while (Date.now() < deadline) {
      await page.waitForTimeout(1000);
      const current = new URL(page.url());
      const offLogin = current.origin === origin && !AUTH_PATH.test(current.pathname) && !(await page.locator("input[type=password]:visible").count().catch(() => 1));
      const onApp = offLogin && (!protectedPatterns.length || matchRoute(protectedPatterns, current.pathname) !== null);
      const cookies = onApp ? (await context.cookies(origin)).length : 0;
      signedInSince = onApp && cookies ? signedInSince || Date.now() : 0;
      if (signedInSince && Date.now() - signedInSince > 4000) return await context.storageState();
    }
    throw new Error("Timed out waiting for sign-in.");
  } finally {
    await browser.close();
  }
}

/**
 * Reclassify screens hidden behind a login: redirects that several routes share are a sign-in wall, and a
 * parameterised route under a walled route needs the same login.
 */
export function markLoginWalls(screens) {
  const landings = new Map();
  for (const s of screens) if (s.status === "redirect") landings.set(s.landed, (landings.get(s.landed) || 0) + 1);
  for (const s of screens) if (s.status === "redirect" && landings.get(s.landed) > 1) s.status = "login";
  const walled = screens.filter((s) => s.status === "login" && s.pattern !== "/").map((s) => s.pattern);
  for (const s of screens) {
    if (s.status === "needs-example" && walled.some((w) => s.pattern.startsWith(w + "/"))) Object.assign(s, { status: "login", landed: "parent route needs login" });
  }
  return screens;
}

async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  await page.waitForTimeout(400);
}

/**
 * Visit a deployed app and capture one screen per route at 2x, following same-origin links to find examples
 * for parameterised routes and to record the flow between screens.
 *
 * `auth` may carry `headers`, a Playwright `storageState`, or `login: { url, username, password }`. Only GET
 * navigations happen, and logout or destructive-looking paths are never visited. Returns
 * `{ baseUrl, screens, edges }` where each screen has a `status` of captured, redirect, login, needs-example,
 * or error.
 */
export async function captureInventory({ baseUrl, routes, auth = {}, device = { width: 1440, height: 900 }, maxPages = 60, log = () => {} }) {
  const origin = new URL(baseUrl).origin;
  const known = routes.map((r) => r.pattern);
  const screens = new Map(routes.map((r) => [r.pattern, { pattern: r.pattern, file: r.file, source: "code", status: hasParams(r.pattern) ? "needs-example" : "pending" }]));
  const edges = new Set();
  const queue = [...new Set(["/", ...known.filter((p) => !hasParams(p))])].map((p) => new URL(p, origin).href);
  const queued = new Set(queue);
  let visits = 0;

  const chromium = loadChromium();
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  try {
    const context = await browser.newContext({
      viewport: device, deviceScaleFactor: 2,
      extraHTTPHeaders: auth.headers || {},
      ...(auth.storageState ? { storageState: auth.storageState } : {}),
    });
    const page = await context.newPage();
    if (auth.login) await signIn(page, auth.login, log);

    while (queue.length && visits < maxPages) {
      const href = queue.shift();
      const requested = new URL(href);
      const pattern = matchRoute(known, requested.pathname) || discoveredPattern(requested.pathname);
      if (VISITED.has(screens.get(pattern)?.status)) continue;
      visits += 1;
      const screen = screens.get(pattern) || { pattern, file: null, source: "crawl" };
      screens.set(pattern, screen);
      screen.url = requested.pathname + requested.search;
      try {
        const response = await page.goto(href, { waitUntil: "load", timeout: 30000 });
        await settle(page);
        const landed = new URL(page.url());
        const status = response?.status() ?? 0;
        const contentType = response?.headers()["content-type"] || "text/html";
        if (!contentType.includes("html")) {
          if (screen.source === "crawl") screens.delete(pattern);
          else Object.assign(screen, { status: "error", error: `Not a page (${contentType.split(";")[0]})` });
          continue;
        }
        const landedOnAuth = landed.origin !== origin || (AUTH_PATH.test(landed.pathname) && !AUTH_PATH.test(requested.pathname));
        if (status === 401 || status === 403 || landedOnAuth) {
          Object.assign(screen, { status: "login", landed: landed.origin === origin ? landed.pathname : landed.origin });
          log(`login   ${pattern} -> ${screen.landed}`);
          if (landed.origin === origin && !queued.has(landed.href.split("#")[0])) {
            queued.add(landed.href.split("#")[0]);
            queue.unshift(landed.href.split("#")[0]);
          }
          continue;
        }
        if (landed.pathname !== requested.pathname) {
          const target = matchRoute(known, landed.pathname) || discoveredPattern(landed.pathname);
          if (target !== pattern) {
            Object.assign(screen, { status: "redirect", landed: landed.pathname });
            edges.add(`${pattern}\u0000${target}`);
            log(`redirect ${pattern} -> ${landed.pathname}`);
            if (!queued.has(landed.href)) {
              queued.add(landed.href);
              queue.unshift(landed.href);
            }
            continue;
          }
        }
        if (status >= 400) {
          Object.assign(screen, { status: "error", error: `HTTP ${status}` });
          log(`error   ${pattern} HTTP ${status}`);
          continue;
        }
        const { title, links, height } = await page.evaluate(() => ({
          title: document.title,
          height: document.documentElement.scrollHeight,
          links: [...document.querySelectorAll("a[href]")].map((a) => a.href),
        }));
        screen.png = await page.screenshot({ type: "png" });
        Object.assign(screen, { status: "captured", title, height });
        log(`capture ${pattern} (${title})`);
        for (const link of links) {
          let url;
          try { url = new URL(link); } catch { continue; }
          if (url.origin !== origin || UNSAFE_PATH.test(url.pathname) || NOT_A_SCREEN.test(url.pathname)) continue;
          url.hash = "";
          url.search = "";
          const target = matchRoute(known, url.pathname) || discoveredPattern(url.pathname);
          if (target !== pattern) edges.add(`${pattern}\u0000${target}`);
          if (!queued.has(url.href) && !VISITED.has(screens.get(target)?.status)) {
            queued.add(url.href);
            queue.push(url.href);
          }
        }
      } catch (error) {
        Object.assign(screen, { status: "error", error: String(error.message || error).split("\n")[0] });
        log(`error   ${pattern} ${screen.error}`);
      }
    }
    for (const screen of screens.values()) if (screen.status === "pending") screen.status = "unvisited";
    markLoginWalls([...screens.values()]);
    return {
      baseUrl: origin,
      visits,
      screens: [...screens.values()].map((s) => ({ ...s, id: slug(s.pattern) })).sort((a, b) => a.pattern.localeCompare(b.pattern)),
      edges: [...edges].map((e) => e.split("\u0000")).filter(([from, to]) => from !== to),
    };
  } finally {
    await browser.close();
  }
}
