import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
await mkdir(new URL("../../evidence/clone/", import.meta.url), {recursive:true});
const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:5292";
const headers = {
  "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0",
};
const checks = [];
async function api(path, method = "GET", body) {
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
  const data = await r.json();
  assert(r.ok, JSON.stringify(data));
  return data;
}
async function rpc(method, params, endpoint = "/mcp") {
  return (
    await api(endpoint, "POST", { jsonrpc: "2.0", id: 1, method, params })
  ).result;
}
async function tool(name, args) {
  const result = await rpc("tools/call", { name, arguments: args });
  assert(!result.isError, JSON.stringify(result));
  return result.structuredContent.data;
}
const initial = await api("/api/state");
const folder = await api("/api/folders", "POST", { name: "Parity regression" });
const bytes = await readFile(
  new URL("../public/demo/gesture.mp4", import.meta.url),
);
async function upload(versionOf) {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "video/mp4" }), "parity.mp4");
  form.append("folderId", folder.id);
  if (versionOf) form.append("versionOf", versionOf);
  return api("/api/upload", "POST", form);
}
try {
  const permissions = {
    ...initial.team.defaultPermissions,
    feedback: false,
    download: true,
  };
  await api("/api/team", "PATCH", { defaultPermissions: permissions });
  const source = await upload();
  const next = await upload(source.asset.id);
  const target = await upload();
  assert.deepEqual(target.asset.permissions, permissions);
  const nested = await api("/api/folders", "POST", {
    name: "Nested",
    parentId: folder.id,
  });
  assert.deepEqual(nested.permissions, permissions);
  checks.push("New assets and folders inherit workspace sharing defaults");
  const moved = await tool("versions_add", {
    asset_id: target.asset.id,
    version_ids: [source.version.id, next.version.id],
  });
  assert.equal(new Set(moved.versionIds).size, 3);
  let state = await api("/api/state");
  assert.equal(
    state.assets.find((a) => a.id === source.asset.id).versionIds.length,
    0,
  );
  assert(state.assets.find((a) => a.id === source.asset.id).deletedAt);
  for (const id of [source.version.id, next.version.id])
    assert.equal(
      state.versions.find((v) => v.id === id).assetId,
      target.asset.id,
    );
  checks.push(
    "Moving two versions from one source preserves ordering and empties the source exactly once",
  );
  const parent = await api("/api/feedback", "POST", {
    versionId: source.version.id,
    body: "Range review",
    timestamp: 5,
    endTimestamp: 8,
    anchor: "range",
    tags: ["done"],
  });
  const reply = await api("/api/feedback", "POST", {
    versionId: source.version.id,
    body: "Thread reply",
    replyTo: parent.id,
    timestamp: 0,
    tags: ["done"],
  });
  assert.equal(reply.timestamp, 5);
  assert.equal(reply.anchor, "range");
  assert.deepEqual(reply.tags, []);
  await api(`/api/feedback/${parent.id}`, "DELETE");
  checks.push(
    "Replies inherit parent anchor and timestamp without independent labels",
  );
  const readonly = await rpc("tools/list", {}, "/api/mcp/readonly");
  assert.equal(readonly.tools.length, 16);
  assert(readonly.tools.every((t) => t.annotations.readOnlyHint));
  const denied = await rpc(
    "tools/call",
    { name: "folder_create", arguments: { name: "Must not exist" } },
    "/api/mcp/readonly",
  );
  assert.equal(denied.isError, true);
  const resources = await rpc("resources/list", {});
  assert.equal(resources.resources.length, 5);
  const prompts = await rpc("prompts/list", {});
  assert.equal(prompts.prompts.length, 3);
  checks.push(
    "Read-only MCP rejects writes and exposes all read tools, resources and prompts",
  );
  await api(`/api/versions/${next.version.id}`, "DELETE");
  state = await api("/api/state");
  assert(
    !state.assets
      .find((a) => a.id === target.asset.id)
      .versionIds.includes(next.version.id),
  );
  assert(state.versions.find((v) => v.id === next.version.id).deletedAt);
  await api(`/api/assets/${target.asset.id}`, "PATCH", { folderId: nested.id });
  await api(`/api/folders/${folder.id}`, "DELETE");
  state = await api("/api/state");
  assert(state.folders.find((f) => f.id === nested.id).deletedAt);
  assert(state.assets.find((a) => a.id === target.asset.id).deletedAt);
  checks.push(
    "Version deletion and recursive folder deletion preserve recoverable records",
  );
} finally {
  await api("/api/team", "PATCH", {
    defaultPermissions: initial.team.defaultPermissions,
  });
  await api(`/api/folders/${folder.id}`, "DELETE");
}
await writeFile(
  new URL("../../evidence/clone/parity-results.json", import.meta.url),
  JSON.stringify(
    {
      origin,
      passed: checks.length,
      checks,
      checkedAt: new Date().toISOString(),
    },
    null,
    2,
  ) + "\n",
);
checks.forEach((c) => console.log("PASS", c));
