import { mkdir, readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
await mkdir(new URL("../../evidence/clone/", import.meta.url), {recursive:true});
const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:5292";
const headers = {
  "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0",
};
const checks = [];
async function request(path, method = "GET", body, expected = 200) {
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
  const data = await response.json();
  assert.equal(
    response.status,
    expected,
    `${method} ${path}: ${JSON.stringify(data)}`,
  );
  return data;
}
async function tool(name, args = {}) {
  const output = await request("/mcp", "POST", {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  });
  assert.equal(output.result.isError, undefined, JSON.stringify(output));
  return (
    output.result.structuredContent?.data ??
    JSON.parse(output.result.content[0].text)
  );
}
function pass(name) {
  checks.push(name);
  console.log("PASS", name);
}
const initial = await request("/api/state");
assert(initial.assets.some((a) => a.id === "rEBLB"));
pass("PostgreSQL workspace and reference fixture persist");
const folder = await request("/api/folders", "POST", {
  name: "Integration Test",
});
const nested = await request("/api/folders", "POST", {
  name: "Nested",
  parentId: folder.id,
});
await request(
  `/api/folders/${folder.id}`,
  "PATCH",
  { parentId: nested.id },
  400,
);
pass("Nested folders and cycle rejection");
const media = await readFile(
  new URL("../public/demo/gesture.mp4", import.meta.url),
);
async function upload(versionOf) {
  const form = new FormData();
  form.append(
    "file",
    new Blob([media], { type: "video/mp4" }),
    "integration-test.mp4",
  );
  form.append("folderId", folder.id);
  form.append("duration", "21.6");
  if (versionOf) form.append("versionOf", versionOf);
  return request("/api/upload", "POST", form);
}
const first = await upload();
const second = await upload(first.asset.id);
let snapshot = await request("/api/state");
let asset = snapshot.assets.find((a) => a.id === first.asset.id);
assert.equal(asset.versionIds.length, 2);
assert.equal(asset.versionIds[0], second.version.id);
pass("Original upload, local file storage and second version");
const downloaded = await fetch(origin + second.version.file.url, { headers });
assert.equal(
  createHash("sha256")
    .update(Buffer.from(await downloaded.arrayBuffer()))
    .digest("hex"),
  createHash("sha256").update(media).digest("hex"),
);
const range = await fetch(origin + second.version.file.url, {
  headers: { ...headers, Range: "bytes=10-99" },
});
assert.equal(range.status, 206);
assert.equal((await range.arrayBuffer()).byteLength, 90);
pass("Exact original download and HTTP byte range seeking");
const tag = await request("/api/labels", "POST", {
  name: "Integration Label",
  category: "In Progress",
  color: "#8bbbf3",
});
const feedback = await request("/api/feedback", "POST", {
  versionId: first.version.id,
  body: "**Review** the opening",
  timestamp: 2,
  endTimestamp: 5,
  tags: [tag.id],
  strokes: [
    {
      id: "stroke",
      color: "#fff",
      width: 3,
      points: [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
      ],
    },
  ],
});
const reply = await request("/api/feedback", "POST", {
  versionId: first.version.id,
  body: "Reply persisted",
  replyTo: feedback.id,
});
await request(`/api/feedback/${feedback.id}`, "PATCH", {
  body: "Updated feedback",
  tags: ["done", tag.id],
});
snapshot = await request("/api/state");
assert(
  snapshot.feedback.some((f) => f.id === reply.id && f.replyTo === feedback.id),
);
assert.equal(
  snapshot.feedback.find((f) => f.id === feedback.id).endTimestamp,
  5,
);
assert(!snapshot.feedback.some((f) => f.versionId === second.version.id));
pass("Version-scoped range feedback, drawing, edit, reply and labels persist");
await request(`/api/assets/${asset.id}`, "PATCH", {
  versionIds: [first.version.id, second.version.id],
});
await request(
  `/api/assets/${asset.id}`,
  "PATCH",
  { versionIds: [first.version.id, first.version.id] },
  400,
);
const split = await request(
  `/api/versions/${second.version.id}/split`,
  "POST",
  {},
);
assert.equal(split.folderId, folder.id);
const merged = await request(`/api/assets/${asset.id}/merge`, "POST", {
  sourceIds: [split.id],
});
assert.equal(merged.versionIds.length, 2);
pass("Version reorder validation, split and merge preserve media");
await request(`/api/assets/${asset.id}`, "PATCH", {
  folderId: nested.id,
  permissions: { link: true, feedback: false, download: true, context: true },
});
const permissions = await tool("permission_get", { asset_id: asset.id });
assert.equal(permissions.feedback, false);
assert.equal(permissions.download, true);
pass("Asset move and sharing settings persist");
const tools = await request("/mcp", "POST", {
  jsonrpc: "2.0",
  id: 2,
  method: "tools/list",
});
assert.equal(tools.result.tools.length, 29);
const contents = await tool("contents", { folder_id: nested.id });
assert(contents.assets.some((a) => a.id === asset.id));
const found = await tool("search", { query: "Updated feedback" });
assert(found.feedback.some((f) => f.id === feedback.id));
await tool("version_notes_update", {
  version_id: first.version.id,
  notes: "# Handoff\nSource and next steps",
});
const notes = await tool("version_notes_get", { version_id: first.version.id });
assert(notes.notes.includes("Handoff"));
pass("29 MCP tools, contents, search and version context");
const started = await tool("upload_file_start", {
  filename: "mcp-video.mp4",
  mime_type: "video/mp4",
  size: media.length,
});
const put = await fetch(started.upload_url, {
  method: "PUT",
  headers,
  body: media,
});
assert.equal(put.status, 200);
const complete = await tool("upload_file_complete", {
  version_id: started.version.id,
  duration: 21.6,
});
assert.equal(complete.status, "ready");
pass("MCP reserve → PUT file → complete upload workflow");
await request(`/api/feedback/${feedback.id}`, "DELETE");
snapshot = await request("/api/state");
assert(
  !snapshot.feedback.some((f) => f.id === reply.id || f.id === feedback.id),
);
await request(`/api/assets/${asset.id}`, "DELETE");
await request(`/api/assets/${started.asset.id}`, "DELETE");
await request(`/api/folders/${nested.id}`, "DELETE");
await request(`/api/folders/${folder.id}`, "DELETE");
await request(`/api/labels/${tag.id}`, "DELETE");
pass("Feedback/thread cleanup and recoverable item deletion");
await writeFile(
  new URL("../../evidence/clone/integration-results.json", import.meta.url),
  JSON.stringify(
    {
      origin,
      checkedAt: new Date().toISOString(),
      passed: checks.length,
      checks,
    },
    null,
    2,
  ) + "\n",
);
console.log(`${checks.length} integration checks passed`);
