import assert from "node:assert/strict";
const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:5292";
const headers = { "Content-Type": "application/json", "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" };
async function call(name, args) {
  const response = await fetch(origin + "/mcp", { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
  return (await response.json()).result;
}
const first = await call("get_frame", { asset_id: "rEBLB", timestamp: 3 });
assert(!first.isError);
const second = await call("get_frame", { asset_id: "rEBLB", timestamp: 3 });
assert.deepEqual(second.structuredContent, first.structuredContent);
const frame = first.structuredContent.data;
const response = await fetch(origin + "/api/feedback", { method: "POST", headers, body: JSON.stringify({ versionId: frame.version_id, body: "Native frame failure test", visuals: [{ kind: "screen", start: 0, end: 1, file: { key: "missing-frame-test", name: "Missing", mime: "video/mp4", size: 1, url: "/demo/missing-frame-test.mp4" } }] }) });
assert(response.ok);
const comment = await response.json();
try {
  const failed = await call("get_annotated_frames", { feedback_id: comment.id });
  assert.equal(failed.isError, true);
  assert.match(JSON.stringify(failed), /Native frame extraction failed/);
  assert.equal((await fetch(origin + "/api/jobs", { headers })).status, 404);
  console.log("PASS native frame cache, explicit extraction failure and retired browser queue");
} finally {
  await fetch(origin + "/api/feedback/" + comment.id, { method: "DELETE", headers });
}
