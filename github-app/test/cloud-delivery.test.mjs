import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { VideoJobs } from "../src/jobs.mjs";
import { artifactKey, serveArtifact, storeArtifact, verifyArtifacts } from "../src/artifacts.mjs";

test("the latest renderer state survives an unavailable Cloud dashboard and a Durable Object restart", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const storage = {
    sql: { exec(query, ...values) {
      const rows = db.prepare(query).all(...values);
      return { toArray: () => rows };
    } },
    setAlarm: async time => assert.ok(Number.isFinite(time)),
  };
  const ctx = { storage, blockConcurrencyWhile: fn => fn() };
  const env = { CLOUD_JOB_URL: "https://cloud.example/v1/renders/github", CLOUD_SYNC_SECRET: "test", CLOUD_VIDEOS: {} };
  let jobs = new VideoJobs(ctx, env);
  const id = "a".repeat(64);
  const update = (path, body) => jobs.fetch(new Request("https://jobs.internal" + path, { method: "POST", body: JSON.stringify(body) }));
  const events = [];
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.Authorization, "Bearer test");
    events.push(JSON.parse(init.body));
    return new Response(null, { status: events.length === 1 ? 503 : 200 });
  });
  const input = { id, repository: "example/app", number: 69, headSha: "b".repeat(40), title: "Change" };
  await update("/enqueue", input);
  await jobs.alarm();
  await update(`/job/${id}/start`, { renderSecretHash: "private" });
  jobs = new VideoJobs(ctx, env);
  await jobs.alarm();
  const result = { videoSha256: "c".repeat(64), thumbnailSha256: "d".repeat(64), duration: 30, width: 1920, height: 1080 };
  await update(`/job/${id}/complete`, { result, watchToken: "private" });
  await jobs.alarm();
  await jobs.alarm();
  assert.deepEqual(events.map(event => [event.status, event.revision]), [["queued", 1], ["running", 2], ["ready", 3]]);
  assert.ok(!JSON.stringify(events).includes("private"));
  assert.equal(events.at(-1).media.video, artifactKey(jobs.get(id), "video", result.videoSha256));
});

test("hosted jobs upload, verify and play from the Cloud bucket while existing watch links read the original bucket", async () => {
  const writes = [], reads = [];
  const bucket = name => ({
    put: async key => writes.push([name, key]), head: async key => writes.some(([n,k]) => n === name && k === key),
    get: async key => { reads.push([name,key]); return null; },
  });
  const env = { CLOUD_VIDEOS: bucket("cloud"), VIDEOS: bucket("legacy") };
  const job = { id: "a".repeat(64), cloudStorage: true, repository: "org/repo", number: 69, headSha: "b".repeat(40),
    result: { videoSha256: "c".repeat(64), thumbnailSha256: "d".repeat(64) } };
  for (const kind of ["video","thumbnail"]) {
    const req = new Request("https://example.test", { method: "PUT", headers: { "content-length": "1", "x-cleantake-sha256": job.result[kind + "Sha256"] }, body: "x" });
    assert.equal((await storeArtifact(req, env, job, kind)).status, 200);
  }
  await verifyArtifacts(env, job, job.result);
  const req = new Request("https://example.test");
  await serveArtifact(req, env, job, "video");
  await serveArtifact(req, env, { ...job, cloudStorage: undefined }, "video");
  assert.deepEqual(reads[0], writes[0]);
  assert.match(reads[1][1], /^org-repo\/pr-69\//);
  assert.equal(reads[1][0], "legacy");
});
