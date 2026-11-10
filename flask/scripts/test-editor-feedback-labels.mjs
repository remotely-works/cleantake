import assert from "node:assert/strict";
import { suggestFeedbackLabels } from "../lib/editor/feedback-labels.mjs";

const answers = Object.fromEntries(["edit", "graphics", "important", "music", "sfx"].map((id) => [id, { type: "noul", noul: id === "music" ? .95 : .1 }]));
let calls = 0;
const fetcher = async (url, options) => {
  calls++;
  assert.equal(url, "https://api.typesafe.ai/v1/systemone");
  assert.equal(options.headers.Authorization, "Bearer test-key");
  assert.equal(options.headers["User-Agent"], "OpenAI File Downloader, XaiImageApiFetch/1.0");
  const body = JSON.parse(options.body);
  assert.deepEqual(body.state, { comment: "Lower the music under the dialogue." });
  assert.equal(body.model, "jev-latest");
  assert.deepEqual(Object.keys(body.questions), ["edit", "graphics", "important", "music", "sfx"]);
  assert(Object.values(body.questions).every((item) => item.type === "noul"));
  return Response.json({ answers: { ...answers, done: { type: "noul", noul: 1 } } });
};
assert.deepEqual(await suggestFeedbackLabels("Lower the music under the dialogue.", { apiKey: "test-key", fetcher }), { tags: ["music"] });
assert.deepEqual(await suggestFeedbackLabels("", { apiKey: "test-key", fetcher }), { tags: [] });
assert.equal(calls, 1);
await assert.rejects(suggestFeedbackLabels("x".repeat(6001), { apiKey: "test-key", fetcher }), /6000/);
await assert.rejects(suggestFeedbackLabels("A comment", { apiKey: "test-key", fetcher: async () => Response.json({ answers: {} }) }), /unavailable/);
await assert.rejects(suggestFeedbackLabels("A comment", { apiKey: "test-key", fetcher: async () => Response.json({ secret: "Never return provider details" }, { status: 401 }) }), /^Error: Automatic labels are unavailable\. Select labels manually\.$/);
console.log("PASS Jev labels-only request, multiple bounded questions, probability threshold, manual-only Done, malformed responses and safe provider failures");
