import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:5292";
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
  const result = await r.json();
  assert(r.ok, JSON.stringify(result));
  return result;
}
const transcript = await api("/api/transcribe", "POST", {
  url: "/demo/transcription-test.wav",
});
assert(transcript.transcript.toLowerCase().includes("opening"));
assert(transcript.transcript.toLowerCase().includes("colors"));
assert(transcript.segments.length);
assert(transcript.segments[0].end < 10);
assert(transcript.organized.toLowerCase().includes("opening"));
assert(transcript.organized.toLowerCase().includes("colors"));
assert(!transcript.organized.includes("</think>"));
assert(transcript.organized.length < 500);
checks.push("Native Whisper transcription with timestamped segments");
const media = await readFile(
  new URL("../public/demo/transcode-test.mov", import.meta.url),
);
const form = new FormData();
form.append(
  "file",
  new Blob([media], { type: "video/quicktime" }),
  "prores.mov",
);
const uploaded = await api("/api/upload", "POST", form);
const processed = await api(
  `/api/versions/${uploaded.version.id}/process`,
  "POST",
  {},
);
assert.equal(processed.proxyFile.mime, "video/mp4");
assert(processed.duration > 1.9 && processed.duration < 2.1);
const proxy = await fetch(origin + processed.proxyFile.url, { headers });
assert(proxy.ok);
const proxyBytes = Buffer.from(await proxy.arrayBuffer());
assert.equal(proxyBytes.length, processed.proxyFile.size);
assert.equal(proxyBytes.subarray(4, 8).toString(), "ftyp");
checks.push("ProRes MOV → H.264/AAC web proxy, retaining original");
const rpc = await api("/mcp", "POST", {
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name: "get_frame", arguments: { asset_id: "rEBLB", timestamp: 3 } },
});
const frame =
  rpc.result.structuredContent?.data ?? JSON.parse(rpc.result.content[0].text);
assert.equal(frame.exact_frame_available, true);
assert.equal(frame.timestamp, 3);
const png = await fetch(frame.url, { headers }).then((r) => r.arrayBuffer());
assert.equal(
  Buffer.from(png).subarray(0, 8).toString("hex"),
  "89504e470d0a1a0a",
);
checks.push("Exact MCP frame extraction through native engine");
await api(`/api/assets/${uploaded.asset.id}`, "DELETE");
await writeFile(
  new URL("../../evidence/clone/native-media-results.json", import.meta.url),
  JSON.stringify(
    { checks, transcript, frame, passed: checks.length },
    null,
    2,
  ) + "\n",
);
checks.forEach((v) => console.log("PASS", v));
