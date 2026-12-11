import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseVideoRequest } from "../src/video-request.mjs";
import { downloadCapture } from "../lib/captures.mjs";
import { planFilm } from "../lib/film-plan.mjs";
import { validateFilm } from "../src/film-plan.mjs";
import { compose } from "../lib/composition.mjs";

const attachment = "https://github.com/user-attachments/assets/82ca7131-e39f-4f20-a90e-48dd5d763d78";
const image = "https://private-user-images.githubusercontent.com/123/capture.png?jwt=private";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWisAAAAASUVORK5CYII=", "base64");

test("mentions accept labelled GitHub pastes and keep image URLs out of editorial instructions", () => {
  const request = parseVideoRequest(`@cleantake Explain the new screen.\nAfter:\n\n<img alt="Image" width="100" src="${image}" />\nBefore: ![Old](${attachment})\n> ![Before](https://quoted.example/x)`);
  assert.deepEqual(request.captures, { before: attachment, after: image });
  assert.equal(request.instructions, "Explain the new screen.");
  assert.deepEqual(parseVideoRequest(`@cleantake\n![After](${attachment})`).captures, { after: attachment });
  assert.equal(parseVideoRequest("@cleantake\nBefore: the screen was empty").captures, undefined);
  assert.throws(() => parseVideoRequest("@cleantake\nBefore: https://unrelated.example/x"), /GitHub image/);
  assert.throws(() => parseVideoRequest(`@cleantake\nBefore: ${attachment}\nBefore: ${attachment}`), /one before/);
});

test("capture downloads authenticate GitHub attachments, drop auth on the CDN and reject invalid responses", async () => {
  const calls = [];
  const { bytes, codec } = await downloadCapture(attachment, { githubToken: "test-token", fetcher: async (url, opts) => {
    calls.push([url.hostname, opts.headers.Authorization]);
    return calls.length === 1 ? Response.redirect(image) : new Response(png);
  } });
  assert.deepEqual(bytes, png);
  assert.equal(codec, "png");
  assert.deepEqual(calls, [["github.com", "Bearer test-token"], ["private-user-images.githubusercontent.com", undefined]]);
  for (const [response, error] of [[Response.redirect("http://127.0.0.1/"), /GitHub image/], [new Response("sign in"), /PNG or JPEG/],
    [new Response(png, { headers: { "content-length": 20000000 } }), /10 MiB/], [new Response(null, {status: 403}), /HTTP 403/]]) {
    await assert.rejects(downloadCapture(attachment, { fetcher: async () => response }), error);
  }
});

test("the planner sees both pictures and the composition uses the matching local images", async () => {
  const folder = await mkdtemp(join(tmpdir(), "ct-visuals-"));
  const roles = ["before", "after"];
  const file = { path: "dashboard.js", patch: "-old\n+new" };
  const ctx = { repository: "team/product", number: 9, title: "Dashboard", files: [file], captures: roles.map(role => ({ role })) };
  const scenes = roles.map(capture => ({ headline: capture, message: "Dashboard", narration: "See the dashboard change.", evidencePath: file.path, capture }));
  const plan = { title: "Dashboard", subtitle: "Repository settings", scenes, limitations: [] };
  const visualEvidence = roles.map(role => ({ role, data: png.toString("base64") }));
  let calls = 0;
  try {
    const result = await planFilm(ctx, { env: { OPENROUTER_API_KEY: "test" }, visualEvidence, fetcher: async (_, args) => {
      const { messages } = JSON.parse(args.body);
      assert.deepEqual(messages[0].content.filter(c => c.type === "image_url").map(c => c.image_url.url), visualEvidence.map(c => `data:image/png;base64,${c.data}`));
      assert.match(messages[0].content[0].text, /dashboard\.js/);
      const call = { name: "finish_film", arguments: JSON.stringify(plan) };
      return Response.json({ model: "test", choices: [{ message: { role: "assistant", tool_calls: [{ id: String(++calls), type: "function", function: call }] } }] });
    } });
    assert.equal(calls, 1);
    assert.throws(() => validateFilm(ctx, { ...plan, scenes: [scenes[1]] }), /supplied capture/);
    assert.throws(() => validateFilm(ctx, { ...plan, scenes: [...scenes].reverse() }), /supplied capture/);
    await compose(folder, ctx, result, roles.map(role => ({ duration: 2, src: `audio/${role}.wav` })));
    for (const [i, role] of roles.entries()) {
      const source = await readFile(join(folder, `scenes/s${i + 1}.html`), "utf8");
      assert.ok(source.includes(`src="../assets/capture-${role}.png"`));
      assert.ok(source.includes("object-fit: contain"));
    }
  } finally { await rm(folder, { recursive: true, force: true }); }
});
