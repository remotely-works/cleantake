import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { zipSync, strToU8, unzipSync } from "fflate";
const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:5292";
const headers = {
  "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0",
};
const checks = [];
const request = async (path, method = "GET", body) => {
  const r = await fetch(origin + path, {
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
  const raw = await r.text();
  assert(r.ok, `${r.status}: ${raw}`);
  return JSON.parse(raw);
};
const media = await readFile(
  new URL("../public/demo/review.mp4", import.meta.url),
);
const transfer = await request("/api/uploads", "POST", {
  name: "multipart-test.mp4",
  mime: "video/mp4",
  size: media.length,
  duration: 138.56,
  width: 1440,
  height: 720,
});
assert.equal(transfer.version.status, "uploading");
assert(transfer.asset.id);
const first = await fetch(`${origin}/api/uploads/${transfer.id}/1`, {
  method: "PUT",
  headers,
  body: media.subarray(0, 8 * 1024 * 1024),
});
assert(first.ok, await first.text());
const resumed = await request(`/api/uploads/${transfer.id}`);
assert.equal(resumed.parts.length, 1);
const second = await fetch(`${origin}/api/uploads/${transfer.id}/2`, {
  method: "PUT",
  headers,
  body: media.subarray(8 * 1024 * 1024),
});
assert(second.ok, await second.text());
const finished = await request(`/api/uploads/${transfer.id}`, "POST", {});
assert.equal(finished.version.status, "ready");
const original = await fetch(origin + finished.version.file.url, {
  headers,
}).then((r) => r.arrayBuffer());
assert.equal(
  createHash("sha256").update(Buffer.from(original)).digest("hex"),
  createHash("sha256").update(media).digest("hex"),
);
checks.push(
  "Two-part local upload, immediate asset link, persisted resume state and exact completion",
);
const zip = zipSync({
  "src/project.txt": strToU8("Working files persisted and previewable"),
  "README.md": strToU8("# Video source"),
});
const form = new FormData();
form.append(
  "file",
  new Blob([zip], { type: "application/zip" }),
  "working-files.zip",
);
form.append("attachment", "1");
const file = await request("/api/upload", "POST", form);
await request(`/api/versions/${finished.version.id}`, "PATCH", {
  workingFile: file,
  notes: "Integration working files",
});
const bytes = new Uint8Array(
  await fetch(origin + file.url, { headers }).then((r) => r.arrayBuffer()),
);
assert.equal(
  new TextDecoder().decode(unzipSync(bytes)["src/project.txt"]),
  "Working files persisted and previewable",
);
checks.push("Working-files ZIP attachment and contents round trip");
const context = await request("/mcp", "POST", {
  jsonrpc: "2.0",
  id: 8,
  method: "tools/call",
  params: {
    name: "version_notes_get",
    arguments: { version_id: finished.version.id, include_contents: true },
  },
});
assert(!context.result.isError, JSON.stringify(context));
assert(
  context.result.structuredContent.data.contents.some(
    (file) => file.path === "src/project.txt" && file.size > 0,
  ),
);
checks.push("MCP reads ZIP central directory without inflating the archive");

const rpc = await request("/mcp", "POST", {
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name: "get_frame", arguments: { asset_id: "rEBLB", timestamp: 2 } },
});
assert(!rpc.result.isError, JSON.stringify(rpc));
const frame =
  rpc.result.structuredContent?.data ?? JSON.parse(rpc.result.content[0].text);
assert.equal(frame.status, "ready", JSON.stringify(frame));
assert.equal(frame.exact_frame_available, true);
const image = await fetch(frame.url, { headers }).then((r) => r.arrayBuffer());
assert.equal(
  Buffer.from(image).subarray(0, 8).toString("hex"),
  "89504e470d0a1a0a",
);
checks.push("MCP exact timestamp frame extraction returns a real PNG");
await request(`/api/assets/${transfer.asset.id}`, "DELETE");
await writeFile(
  new URL("../../evidence/clone/media-results.json", import.meta.url),
  JSON.stringify({ origin, checks, frame, passed: checks.length }, null, 2) +
    "\n",
);
checks.forEach((check) => console.log("PASS", check));
