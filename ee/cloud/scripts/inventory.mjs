import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { chmodSync, existsSync } from "node:fs";
import { captureInventory, recordLogin, routesFromPaths } from "../worker/inventory.mjs";

const { values } = parseArgs({
  options: {
    repo: { type: "string" },
    ref: { type: "string" },
    url: { type: "string" },
    app: { type: "string" },
    out: { type: "string" },
    "storage-state": { type: "string" },
    "record-login": { type: "boolean" },
    header: { type: "string", multiple: true },
    "login-url": { type: "string" },
    "max-pages": { type: "string" },
  },
});
if (!values.repo || !values.url || !values.out) {
  console.error("usage: inventory.mjs --repo owner/name --url https://app --out dir [--app path] [--storage-state file] [--header 'K: V'] [--login-url url]");
  process.exit(2);
}

const gh = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 64 << 20 });
const commit = JSON.parse(gh(`repos/${values.repo}/commits/${values.ref || "HEAD"}`)).sha;
const tree = JSON.parse(gh(`repos/${values.repo}/git/trees/${commit}?recursive=1`)).tree.map((t) => t.path);
const routes = routesFromPaths(tree).filter((r) => !values.app || r.app === values.app);
console.log(`${routes.length} routes from code at ${commit.slice(0, 7)}${values.app ? ` in ${values.app}` : ""}`);

const auth = {};
if (values.header) auth.headers = Object.fromEntries(values.header.map((h) => [h.slice(0, h.indexOf(":")).trim(), h.slice(h.indexOf(":") + 1).trim()]));
if (values["record-login"]) {
  if (!values["storage-state"]) throw new Error("--record-login needs --storage-state <file> to save the session in.");
  const previous = path.join(path.resolve(values.out), "inventory.json");
  const protectedPatterns = existsSync(previous) ? JSON.parse(readFileSync(previous, "utf8")).screens.filter((s) => s.status === "login" && s.pattern !== "/").map((s) => s.pattern) : [];
  const state = await recordLogin({ baseUrl: values.url, protectedPatterns, log: (line) => console.log(line) });
  writeFileSync(values["storage-state"], JSON.stringify(state), { mode: 0o600 });
  chmodSync(values["storage-state"], 0o600);
  console.log(`saved session to ${values["storage-state"]}`);
}
if (values["storage-state"]) auth.storageState = values["storage-state"];
if (values["login-url"]) {
  auth.login = { url: values["login-url"], username: process.env.INVENTORY_USERNAME, password: process.env.INVENTORY_PASSWORD };
  if (!auth.login.username || !auth.login.password) throw new Error("Set INVENTORY_USERNAME and INVENTORY_PASSWORD for --login-url.");
}

const result = await captureInventory({
  baseUrl: values.url, routes, auth, maxPages: Number(values["max-pages"] || 60),
  log: (line) => console.log(line),
});

const out = path.resolve(values.out);
mkdirSync(path.join(out, "captures"), { recursive: true });
const screens = result.screens.map(({ png, ...screen }) => {
  if (!png) return screen;
  const capture = `captures/${screen.id}.png`;
  writeFileSync(path.join(out, capture), png);
  return { ...screen, capture };
});
const inventory = { repository: values.repo, commit, app: values.app || null, baseUrl: result.baseUrl, capturedAt: new Date().toISOString(), visits: result.visits, screens, edges: result.edges };
writeFileSync(path.join(out, "inventory.json"), JSON.stringify(inventory, null, 2));
const template = readFileSync(new URL("./inventory-viewer.html", import.meta.url), "utf8");
writeFileSync(path.join(out, "index.html"), template.replace("__INVENTORY__", () => JSON.stringify(inventory).replace(/</g, "\\u003c")));

const counts = screens.reduce((acc, s) => ({ ...acc, [s.status]: (acc[s.status] || 0) + 1 }), {});
console.log(JSON.stringify({ out, visits: result.visits, edges: result.edges.length, ...counts }));
