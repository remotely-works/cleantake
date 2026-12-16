import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const storageDir = mkdtempSync(path.join(tmpdir(), "cleantake-cloud-blobs-"));
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || "postgres://localhost:5432/cleantake_cloud_test";
process.env.CLEANTAKE_STORAGE = 'local';
process.env.LOCAL_STORAGE_DIR = storageDir;
process.env.S3_BUCKET = '';
process.env.WORKER_URL = '';
process.env.ELEVENLABS_API_KEY = "test_el_key";
process.env.OPENROUTER_API_KEY = "test_or_key";
process.env.SLACK_BOT_TOKEN = "xoxb-test-token";
process.env.SLACK_DEFAULT_CHANNEL_ID = "C_VIDEO_PR_UPDATES";

const { getSql, closeSql } = await import("../db/client.mjs");
const { seedDatabase } = await import("../db/seed.mjs");
const { startDeviceFlow, approveDeviceCode, pollDeviceToken, requireAuth, createSession, upsertOAuthUser } = await import("../lib/auth.mjs");
const { resolveOrgConfig, upsertRepoBrand } = await import("../lib/brand.mjs");
const { brandFileFromRow, brandRowFromFile, countBrandValues, mergeBrandFiles, parseBrandFile, stringifyBrandFile, writeBrandValue } = await import("../lib/brand-file.mjs");
const { listOrgRepos, syncOrgRepos, updateRepoSettings } = await import("../lib/repos.mjs");
const { pushStoryboardVersion, pullStoryboardVersion, updateStoryboardSelection, getStoryboardWithVersions } = await import("../lib/storyboards.mjs");
const { applyStripeEvent, checkSpendCap, orgUsageSummary } = await import("../lib/billing.mjs");
const { proxyNarrate, proxyPlan } = await import("../lib/proxies.mjs");
const { completeRenderJob, createRenderJob } = await import("../lib/renders.mjs");
const { playerKey, signedVideoResponse, isSharedPrVideo } = await import("../lib/slack-player.mjs");
const { refuseRenderer, rendererBrand, syncGithubRender } = await import("../lib/github-renders.mjs");
const { handleInstallationWebhook } = await import("../lib/org-sync.mjs");

const { putObject } = await import("../lib/storage.mjs");

const sql = getSql();
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

function mockSlack() {
  const calls = [];
  let uploads = 0;
  async function fetchImpl(url, init) {
    if (url === "https://files.slack.com/upload") {
      assert.equal(init.headers.Authorization, undefined);
      const bytes = await new Response(init.body).text();
      assert.equal(bytes.length, Number(init.headers["Content-Length"]));
      calls.push({ method: "upload", bytes });
      return new Response("OK");
    }
    const method = new URL(url).pathname.split("/").pop();
    const body = init.body instanceof URLSearchParams ? Object.fromEntries(init.body) : JSON.parse(init.body);
    calls.push({ method, body });
    switch (method) {
      case "files.getUploadURLExternal":
        return Response.json({ ok: true, upload_url: "https://files.slack.com/upload", file_id: `F${++uploads}` });
      case "files.completeUploadExternal":
        assert.deepEqual(Object.keys(body), ["files"]);
        return Response.json({ ok: true, files: body.files });
      case "chat.postMessage":
        return Response.json({ ok: true, ts: "1764600000.000100", channel: body.channel });
      case "chat.update":
        return Response.json({ ok: true, ts: body.ts, message: { files: body.file_ids.map(id => ({ id })) } });
      default:
        assert.fail(method);
    }
  }
  return { calls, fetchImpl };
}

test.before(async () => {
  await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await seedDatabase(sql);
  await sql`INSERT INTO users (id, email, name) VALUES ('user_remotely_admin', 'admin@remotely.works', 'Remotely Admin')`;
  await sql`INSERT INTO memberships (org_id, user_id, role) VALUES ('org_remotely_works', 'user_remotely_admin', 'admin')`;
});

test.after(async () => {
  await closeSql();
  rmSync(storageDir, { recursive: true, force: true });
});

test("1. Seeded remotely-works org has 6 active repos and two-tier brand inheritance (Remotely -> Hindsight)", async () => {
  const repos = await listOrgRepos(sql, "org_remotely_works", { includeDisconnected: true });
  assert.equal(repos.length, 6);
  const names = repos.map((r) => r.full_name).sort();
  assert.deepEqual(names, [
    "remotely-works/cleantake",
    "remotely-works/hindsight",
    "remotely-works/platform",
    "remotely-works/remotely-automations",
    "remotely-works/select-mage",
    "remotely-works/skunkworks-experiements",
  ]);
  assert(repos.every((r) => !r.storyboard_auto_update && r.slack_notifications_enabled));
  assert.deepEqual(repos.filter(r => !r.pr_videos_enabled).map(r => r.name), ["select-mage"]);

  // Org default brand (Remotely)
  const orgCfg = await resolveOrgConfig(sql, "org_remotely_works");
  assert.equal(orgCfg.brand.name, "remotely");
  assert.equal(orgCfg.brand.tokens.displayFont, "Roobert");
  assert.equal(orgCfg.brand.tokens.ink, "#14151F");
  assert.equal(orgCfg.brand.tokens.accent, "#5047E2");
  assert.equal(orgCfg.brand.tokens.muted, "#666666");
  assert.equal(orgCfg.brand.tokens.titleUnderline, undefined, "the lime underline belongs to CleanTake, not to Remotely");
  assert.equal(orgCfg.brand.tokens.footerLine, undefined, "Remotely is the company, not one of its products");
  assert(!orgCfg.brand.files.some((f) => Buffer.from(f.content_base64, "base64").toString().includes("#E4F222")));

  const ctCfg = await resolveOrgConfig(sql, "org_remotely_works", "remotely-works/cleantake");
  assert.equal(ctCfg.brand.tokens.titleUnderline, "#E4F222");
  assert.equal(ctCfg.brand.tokens.displayFont, "Roobert");
  assert.equal(ctCfg.brand.tokens.footerLine, "A Remotely product");
  assert.equal(ctCfg.brand.tokens.positioning, "Don’t just announce your new feature. Show it in a video.");
  assert.match(ctCfg.voice.rules, /Name no competitors/);
  assert.equal(ctCfg.voice.default, "sarah");
  for (const key of ["wordmark", "lockup", "mark", "accentStrong", "frame"]) {
    assert.equal(ctCfg.brand.tokens[key], undefined, `${key} was cut from the brand`);
  }
  assert.equal(orgCfg.brand.tokens.positioning, "We hire AI engineers onto your team. We put AI to work inside your business.");
  assert.match(orgCfg.voice.rules, /Hire AI engineers, Deploy AI/);
  const platformCfg = await resolveOrgConfig(sql, "org_remotely_works", "remotely-works/platform");
  for (const key of ["positioning", "promise", "audience", "problem", "differentiators", "useCases"]) {
    assert.notEqual(ctCfg.brand.tokens[key], orgCfg.brand.tokens[key], `CleanTake sets its own ${key}`);
    assert.equal(platformCfg.brand.tokens[key], undefined, `a repository never inherits the company's ${key}`);
  }
  assert.equal(platformCfg.brand.tokens.accent, "#5047E2");
  assert.match(platformCfg.voice.rules, /never “Remotely.Works”/);

  // Repo override (Hindsight) inherits Roobert/footer from Remotely while overriding accent/ground/CTA
  const hsCfg = await resolveOrgConfig(sql, "org_remotely_works", "remotely-works/hindsight");
  assert.equal(hsCfg.brand.name, "hindsight");
  assert.equal(hsCfg.brand.inheritedFrom, "remotely");
  assert.equal(hsCfg.brand.tokens.displayFont, "Roobert");
  assert.equal(hsCfg.brand.tokens.footerLine, "A Remotely product");
  assert.equal(hsCfg.brand.tokens.accent, "#6E56CF");
  assert.equal(hsCfg.brand.tokens.ground, "#F6F6F4");
  assert.equal(hsCfg.cta.target, "hindsight update");
  assert.equal(hsCfg.brand.tokens.positioning, undefined, "Hindsight does not inherit Remotely's positioning");
  // Inherited look-dark.json from org + overridden look-light.json & brand.css from repo
  assert(hsCfg.brand.files.some((f) => f.path === "look-dark.json" && f.source === "org"));
  assert(hsCfg.brand.files.some((f) => f.path === "look-light.json" && f.source === "repo"));
});

test("2. CLI device flow auth, OAuth user upsert, and RBAC enforcement", async () => {
  const flow = await startDeviceFlow(sql, { client: "cleantake-cli", origin: "http://127.0.0.1:5300" });
  assert.equal((await pollDeviceToken(sql, flow.device_code)).status, "pending");

  await approveDeviceCode(sql, { userCode: flow.user_code, userId: "user_remotely_admin", orgId: "org_remotely_works" });
  const issued = await pollDeviceToken(sql, flow.device_code);
  assert.equal(issued.status, "approved");
  assert.equal(issued.org, "remotely-works");
  assert(issued.access_token.startsWith("ct_live_"));
  // Token is single-pickup from device_codes
  assert.equal((await pollDeviceToken(sql, flow.device_code)).access_token, undefined);

  // Admin passes admin guard
  const adminReq = new Request("http://127.0.0.1/v1/org/config", { headers: { Authorization: `Bearer ${issued.access_token}` } });
  const adminCtx = await requireAuth(adminReq, { minRole: "admin", sql });
  assert.equal(adminCtx.role, "admin");
  const staleOrg = new Request(adminReq);
  staleOrg.headers.set("X-CleanTake-Org", "another-workspace");
  await assert.rejects(requireAuth(staleOrg, { minRole: "admin", sql }), { status: 403 });

  const identity = { email: "dev@remotely.works", name: "Dev", githubId: "gh_999" };
  const owner = await upsertOAuthUser(sql, identity);
  assert.notEqual(owner.orgId, "org_remotely_works");
  await sql`UPDATE memberships SET role = 'creator' WHERE org_id = ${owner.orgId} AND user_id = ${owner.userId}`;
  const { userId, orgId } = await upsertOAuthUser(sql, identity);
  const devSess = await createSession(sql, { userId, orgId, client: "web" });
  const devReq = new Request("http://127.0.0.1/v1/org/repos", { headers: { Authorization: `Bearer ${devSess.token}` } });
  await assert.rejects(requireAuth(devReq, { minRole: "admin", sql }), /Forbidden/);
  const creatorCtx = await requireAuth(devReq, { minRole: "creator", sql });
  assert.equal(creatorCtx.role, "creator");
});

test("3. Repository sync and ordered, repeatable delivery of hosted PR jobs", async () => {
  const synced = await syncOrgRepos(sql, "org_remotely_works", [
    { full_name: "remotely-works/hindsight", name: "hindsight", private: true },
    { full_name: "remotely-works/internal-docs", name: "internal-docs", private: true },
  ], { installationScope: "selected" });
  assert.deepEqual(synced.added, ["remotely-works/internal-docs"]);
  assert.deepEqual(synced.updated, ["remotely-works/hindsight"]);

  const subset2 = await syncOrgRepos(sql, "org_remotely_works", [
    { full_name: "remotely-works/hindsight", name: "hindsight", private: true },
    { full_name: "remotely-works/cleantake", name: "cleantake", private: true },
  ], { installationScope: "selected" });
  assert.deepEqual(subset2.disconnected, ["remotely-works/internal-docs"]);
  const afterSubset = await listOrgRepos(sql, "org_remotely_works", { includeDisconnected: true });
  const reconnected = afterSubset.find(r => r.full_name === "remotely-works/cleantake");
  assert.equal(reconnected.connection_mode, "github_app");
  assert.equal(reconnected.pr_videos_enabled, false);
  assert.equal(reconnected.slack_notifications_enabled, false);
  await updateRepoSettings(sql, "org_remotely_works", reconnected.id, { pr_videos_enabled: true, slack_notifications_enabled: true });
  assert.equal(afterSubset.find((r) => r.full_name === "remotely-works/hindsight").connection_mode, "github_app");
  assert.equal(afterSubset.find((r) => r.full_name === "remotely-works/internal-docs").connection_mode, "none");
  const connectedOnly = await listOrgRepos(sql, "org_remotely_works");
  assert(!connectedOnly.some((r) => r.full_name === "remotely-works/internal-docs"), "default listOrgRepos hides unconnected repos");

  const event = {
    id: "a".repeat(64), number: 69, repository: "remotely-works/cleantake", headSha: "b".repeat(40),
    title: "PR video", createdAt: Date.now(), revision: 1, status: "running",
  };
  const slack = mockSlack();
  let rejectAttachment = true;
  const options = { origin: "http://127.0.0.1:5300", fetchImpl: async (url, init) => {
    if (url.endsWith("/chat.update") && rejectAttachment) return Response.json({ ok: false, error: "ratelimited" });
    return slack.fetchImpl(url, init);
  } };
  assert.deepEqual(await syncGithubRender(sql, { ...event, repository: "remotely-works/internal-docs" }, options), { ignored: true });
  await syncGithubRender(sql, event, options);
  const [{ id }] = await sql`SELECT id FROM render_jobs WHERE renderer_job_id = ${event.id}`;
  await updateRepoSettings(sql, "org_remotely_works", event.repository, { pr_videos_enabled: false });
  const media = { video: `pr-videos/${event.id}/${"c".repeat(64)}.mp4`, thumbnail: `pr-videos/${event.id}/${"d".repeat(64)}.jpg`, width: 1920, height: 1080, duration: 30 };
  await putObject(media.video, Buffer.from("renderer MP4"), "video/mp4");
  const ready = { ...event, status: "ready", revision: 2, media };
  await assert.rejects(syncGithubRender(sql, { ...ready, media: { ...media, video: media.video.replace(event.id, "x") } }, options), /Invalid renderer media/);
  await assert.rejects(syncGithubRender(sql, ready, options), /ratelimited/);
  rejectAttachment = false;
  await Promise.all([syncGithubRender(sql, ready, options), syncGithubRender(sql, ready, options)]);
  await syncGithubRender(sql, event, options);
  const [job] = await sql`SELECT * FROM render_jobs WHERE id = ${id}`;
  assert.equal(job.status, "completed");
  assert.equal(job.output_storage_key, media.video);
  assert.equal(job.thumbnail_storage_key, media.thumbnail);
  assert.equal(slack.calls.filter(call => call.method === "chat.postMessage").length, 1);
  assert.equal(slack.calls.filter(call => call.method === "upload").length, 1);
  assert.equal(slack.calls.filter(call => call.method === "chat.update").length, 1);
  assert.equal((await sql`SELECT id FROM usage_events WHERE render_job_id = ${id}`).length, 1);
  await updateRepoSettings(sql, "org_remotely_works", event.repository, { pr_videos_enabled: true });
  await syncGithubRender(sql, { ...event, id: "e".repeat(64), status: "failed", error: "Render stopped" }, options);
  assert.equal((await sql`SELECT error FROM render_jobs WHERE renderer_job_id = ${"e".repeat(64)}`)[0].error, "Render stopped");
});

test("4. Versioned cloud storyboards deduplicate blobs, track diffs, preserve reviewer selection & measured anchors", async () => {
  const ctx = { org_id: "org_remotely_works", org_slug: "remotely-works", user_id: "user_remotely_admin" };
  const imgA = Buffer.from("fake-png-screen-A");
  const imgB = Buffer.from("fake-png-screen-B");
  const imgB2 = Buffer.from("fake-png-screen-B-v2");

  const v1 = await pushStoryboardVersion(sql, ctx, {
    manifest: {
      app: "Hindsight",
      repository: "remotely-works/hindsight",
      platform: "Web",
      device: { kind: "mac", width: 1280, height: 720, cornerRadius: 14 },
      screens: [
        { id: "01-home", title: "Home", flow: "Workspace home" },
        { id: "02-live", title: "Live", flow: "Live session" },
      ],
    },
    captures: [
      { id: "01-home", filename: "01-home.png", content_base64: imgA.toString("base64"), sha256: sha256(imgA), anchors: { heat: { x: 0.7, y: 0.1, w: 0.25, h: 0.3, radius: 20 } } },
      { id: "02-live", filename: "02-live.png", content_base64: imgB.toString("base64"), sha256: sha256(imgB) },
    ],
    commitSha: "aaa111",
    prNumber: 595,
    origin: "http://127.0.0.1:5300",
  });
  assert.equal(v1.version_number, 1);
  assert.deepEqual(v1.diff_summary.added, ["01-home", "02-live"]);

  // Reviewer excludes 02-live on v1
  await updateStoryboardSelection(sql, "org_remotely_works", v1.id, { versionNumber: 1, selectedIds: ["01-home"] });

  // PR #599 updates 02-live and adds 03-ask while 01-home is unchanged
  const v2 = await pushStoryboardVersion(sql, ctx, {
    manifest: {
      app: "Hindsight",
      repository: "remotely-works/hindsight",
      platform: "Web",
      screens: [
        { id: "01-home", title: "Home", flow: "Workspace home" },
        { id: "02-live", title: "Live", flow: "Updated three-card Live" },
        { id: "03-ask", title: "Ask", flow: "First to reply" },
      ],
    },
    captures: [
      { id: "01-home", filename: "01-home.png", content_base64: imgA.toString("base64"), sha256: sha256(imgA), anchors: { heat: { x: 0.7, y: 0.1, w: 0.25, h: 0.3, radius: 20 } } },
      { id: "02-live", filename: "02-live.png", content_base64: imgB2.toString("base64"), sha256: sha256(imgB2) },
      { id: "03-ask", filename: "03-ask.png", content_base64: imgB.toString("base64"), sha256: sha256(imgB) },
    ],
    commitSha: "beef1234",
    prNumber: 599,
    origin: "http://127.0.0.1:5300",
  });
  assert.equal(v2.version_number, 2);
  assert.deepEqual(v2.diff_summary.unchanged, ["01-home"]);
  assert.deepEqual(v2.diff_summary.updated, ["02-live"]);
  assert.deepEqual(v2.diff_summary.added, ["03-ask"]);

  // Both versions remain browsable & pullable with anchors intact
  const history = await getStoryboardWithVersions(sql, "org_remotely_works", v1.id);
  assert.equal(history.versions.length, 2);
  const pulled = await pullStoryboardVersion(sql, "org_remotely_works", v1.id);
  assert.deepEqual(pulled.selectedIds, ["01-home", "03-ask"]);
  assert.equal(pulled.screens[0].anchors.heat.radius, 20);
});

test("5. Managed ElevenLabs/OpenRouter proxies log metered usage, enforce spend caps & Stripe status, and Slack posts idempotently to #video-pr-updates", async () => {
  const ctx = { org_id: "org_remotely_works", org_slug: "remotely-works", user_id: "user_remotely_admin" };
  const fakePcm = Buffer.alloc(1600);
  const voiceRes = await proxyNarrate(sql, ctx, { text: "Hello Remotely team" }, async () => new Response(JSON.stringify({
    audio_base64: fakePcm.toString("base64"),
    alignment: { characters: [..."Hello"], character_start_times_seconds: [0, 0.1, 0.2, 0.3, 0.4], character_end_times_seconds: [0.1, 0.2, 0.3, 0.4, 0.5] },
  }), { status: 200 }));
  assert.equal(Buffer.from(voiceRes.audio_base64, "base64").subarray(0, 4).toString("ascii"), "RIFF");
  assert.equal(voiceRes.words[0].word, "Hello");

  const planRes = await proxyPlan(sql, ctx, { messages: [{ role: "user", content: "Plan video" }] }, async () => new Response(JSON.stringify({
    choices: [{ message: { content: "{}" } }],
    usage: { total_tokens: 1500 },
  }), { status: 200 }));
  assert.equal(planRes.usage.total_tokens, 1500);

  // Complete the PR #599 render job -> posts to Slack #video-pr-updates, and second call updates in place via chat.update
  const [repo] = await sql`SELECT id FROM repositories WHERE full_name = 'remotely-works/hindsight'`;
  const job = await createRenderJob(sql, ctx, { pr_number: 599, repository_id: repo.id }, { origin: "http://127.0.0.1:5300" });
  const { calls: slackCalls, fetchImpl: fakeSlackFetch } = mockSlack();
  const completed1 = await completeRenderJob(sql, job.id, {
    videoBuffer: Buffer.from("mp4-v1"),
    thumbnailBuffer: Buffer.from("jpg-v1"),
    durationSeconds: 32,
    width: 1920,
    height: 1080,
    origin: "http://127.0.0.1:5300",
  }, fakeSlackFetch);
  assert.equal(completed1.slack.skipped, false);
  assert.equal(slackCalls[0].method, "chat.postMessage");
  assert.equal(slackCalls[0].body.channel, "C_VIDEO_PR_UPDATES");

  const sharedJob = { ...completed1.job, slack_message_ts: completed1.slack.ts };
  assert(isSharedPrVideo(sharedJob));
  for (const fields of [{ slack_message_ts: null }, { status: "running" }, { pr_number: null }, { output_storage_key: null }]) {
    assert.equal(isSharedPrVideo({ ...sharedJob, ...fields }), false);
  }
  assert(slackCalls[0].body.text.includes(`/remotely-works/reviews/${job.id}|Watch & review>`));
  assert.equal(slackCalls.find(call => call.method === "upload").bytes, "mp4-v1");
  const attach = slackCalls.find(call => call.method === "chat.update").body;
  assert.deepEqual(attach.file_ids, ["F1"]);
  assert.deepEqual(attach.blocks, []);
  assert.equal(attach.ts, completed1.slack.ts);
  const key = playerKey(completed1.job);
  const oldEmbed = `http://127.0.0.1:5300/v1/renders/${job.id}/slack/${key}`;
  const video = await signedVideoResponse(new Request(oldEmbed), completed1.job, key);
  assert.equal(video.headers.get("content-type"), "video/mp4");
  assert.equal(await video.text(), "mp4-v1");
  const media = new Request(new URL("?media=1", oldEmbed), { headers: { Range: "bytes=0-2" } });
  const partial = await signedVideoResponse(media, completed1.job, key);
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(partial.headers.get("content-range"), "bytes 0-2/6");
  assert.equal(await partial.text(), "mp4");
  assert.equal((await signedVideoResponse(media, completed1.job, "0".repeat(64))).status, 404);

  const completed2 = await completeRenderJob(sql, job.id, {
    videoBuffer: Buffer.from("mp4-v2"),
    thumbnailBuffer: Buffer.from("jpg-v2"),
    durationSeconds: 32,
    origin: "http://127.0.0.1:5300",
  }, fakeSlackFetch);
  assert.equal(completed2.slack.updated, true);
  assert.equal((await signedVideoResponse(media, completed2.job, key)).status, 404);
  assert.equal(slackCalls.at(-1).method, "chat.update");
  assert.deepEqual(slackCalls.at(-1).body.file_ids, ["F2"]);
  assert.equal(slackCalls.at(-1).body.ts, completed1.slack.ts);
  assert.equal(slackCalls.filter(call => call.method === "chat.postMessage").length, 1);

  // Usage summary reflects voice + plan + render events
  const summary = await orgUsageSummary(sql, "org_remotely_works");
  assert.equal(summary.seat_price_usd, 10);
  assert(summary.monthly_spent_cents > 0);
  assert(summary.by_kind.some((k) => k.kind === "voice"));
  assert(summary.by_kind.some((k) => k.kind === "plan"));
  assert(summary.by_kind.some((k) => k.kind === "render"));

  // Stripe subscription canceled webhook blocks further paid usage (402)
  await applyStripeEvent(sql, { type: "checkout.session.completed", data: { object: { mode: "subscription", payment_status: "no_payment_required", client_reference_id: "org_remotely_works", customer: "cus_1", subscription: "sub_1", metadata: { seats: "1" } } } });
  await applyStripeEvent(sql, { type: "customer.subscription.deleted", data: { object: { id: "sub_1" } } });
  await assert.rejects(checkSpendCap(sql, "org_remotely_works"), /canceled/);
});

test("6. GitHub installation changes sync selected repositories and uninstall disconnects them", async () => {
  const deps = {
    findOrgInstallation: async (login) => (login === "remotely-works" ? { id: 4242, repository_selection: "selected" } : null),
    fetchInstallationRepos: async (id) => {
      assert.equal(id, 4242);
      return [
        { full_name: "remotely-works/hindsight", name: "hindsight", private: true },
        { full_name: "remotely-works/platform", name: "platform", private: true },
        { full_name: "other-org/leak", name: "leak", private: true },
      ];
    },
  };
  const approved = await handleInstallationWebhook(sql, "installation_repositories", {
    action: "added",
    installation: { id: 4242, account: { login: "Remotely-Works" } },
    repositories_added: [{ full_name: "remotely-works/platform" }],
  }, deps);
  assert.equal(approved.org_id, "org_remotely_works");
  assert.equal(approved.installation_scope, "selected");
  const connected = await listOrgRepos(sql, "org_remotely_works");
  const platform = connected.find((r) => r.full_name === "remotely-works/platform");
  assert.equal(platform.connection_mode, "github_app");
  assert(!connected.some((r) => r.full_name === "other-org/leak"), "sync stays scoped to the org");

  const unknown = await handleInstallationWebhook(sql, "installation", { action: "created", installation: { account: { login: "stranger" } } }, deps);
  assert.equal(unknown.ignored, true);

  const removed = await handleInstallationWebhook(sql, "installation", { action: "deleted", installation: { id: 4242, account: { login: "remotely-works" } } }, deps);
  assert(removed.disconnected.includes("remotely-works/platform"));
  const afterUninstall = await listOrgRepos(sql, "org_remotely_works");
  assert.equal(afterUninstall.length, 0);
  const history = await listOrgRepos(sql, "org_remotely_works", { includeDisconnected: true });
  assert(history.some(r => r.full_name === "remotely-works/cleantake" && !r.connected));
  const [org] = await sql`SELECT github_installation_id FROM orgs WHERE id = 'org_remotely_works'`;
  assert.equal(org.github_installation_id, null);
});

test("7. brand.json is the source of a brand: it validates, round-trips through storage and layers repository overrides", async () => {
  const [orgRow] = await sql`SELECT * FROM org_brands WHERE org_id = 'org_remotely_works'`;
  const orgFile = brandFileFromRow(orgRow);
  assert.equal(orgFile.name, "remotely");
  assert.equal(orgFile.tokens.accent, "#5047E2");
  assert.equal(orgFile.voice.default, "sarah");
  assert.deepEqual(parseBrandFile(stringifyBrandFile(orgFile)), { doc: orgFile, errors: [] });

  const rejected = parseBrandFile({ theme: "sepia", colors: {}, tokens: { accent: "purple", "bad key": "x" }, voice: { tone: 4 }, cta: [] });
  assert.equal(rejected.errors.length, 6);
  assert.match(rejected.errors.join(" "), /Unknown section “colors”/);
  assert.match(rejected.errors.join(" "), /Accent must be a hex color/);
  assert.equal(parseBrandFile("{ not json").errors.length, 1);
  assert.equal(parseBrandFile("[]").errors[0], "brand.json must be a JSON object.");

  const override = parseBrandFile('{ "tokens": { "accent": " #0f7b6c ", "ink": "", "radius": "12px" }, "cta": { "line": "Try the platform." } }');
  assert.deepEqual(override.errors, []);
  assert.deepEqual(override.doc, { tokens: { accent: "#0F7B6C", radius: "12px" }, cta: { line: "Try the platform." } });
  assert.equal(countBrandValues(override.doc), 3);
  assert.deepEqual(writeBrandValue(override.doc, "cta.line", undefined), { tokens: override.doc.tokens });

  await upsertRepoBrand(sql, "org_remotely_works", "remotely-works/platform", brandRowFromFile(override.doc, { repo: true }));
  const [repoRow] = await sql`SELECT b.* FROM repo_brands b JOIN repositories r ON r.id = b.repository_id WHERE r.full_name = 'remotely-works/platform'`;
  assert.equal(repoRow.name, null);
  assert.equal(repoRow.theme_default, null);
  assert.deepEqual(brandFileFromRow(repoRow), override.doc);

  const resolved = await resolveOrgConfig(sql, "org_remotely_works", "remotely-works/platform");
  const merged = mergeBrandFiles(orgFile, override.doc);
  assert.equal(resolved.brand.name, "remotely");
  assert.deepEqual(resolved.brand.tokens, merged.tokens);
  assert.equal(merged.tokens.positioning, undefined);
  assert.equal(resolved.brand.tokens.accent, "#0F7B6C");
  assert.equal(resolved.brand.tokens.ink, "#14151F");
  assert.equal(resolved.cta.line, "Try the platform.");
  assert.equal(resolved.cta.target, "https://remotely.works");
});

test("8. The hosted renderer reads a repository's layered brand and narrator id with the shared secret", async () => {
  const request = (authorization) => new Request("http://127.0.0.1:5300/v1/renders/github/brand", { headers: authorization ? { authorization } : {} });
  delete process.env.CLOUD_SYNC_SECRET;
  assert.equal(refuseRenderer(request("Bearer renderer-secret")).status, 503);
  process.env.CLOUD_SYNC_SECRET = "renderer-secret";
  assert.equal(refuseRenderer(request()).status, 401);
  assert.equal(refuseRenderer(request("Bearer another-secret")).status, 401);
  assert.equal(refuseRenderer(request("Bearer renderer-secret")), null);

  await syncOrgRepos(sql, "org_remotely_works", [{ full_name: "remotely-works/cleantake", private: true }]);
  await updateRepoSettings(sql, "org_remotely_works", "cleantake", { pr_videos_enabled: true });
  const film = await rendererBrand(sql, "Remotely-Works/CleanTake");
  assert.equal(film.repo, "remotely-works/cleantake");
  assert.deepEqual(Object.keys(film).sort(), ["brand", "cta", "repo", "voice"]);
  assert.deepEqual(Object.keys(film.brand).sort(), ["name", "theme", "tokens"]);
  assert.equal(film.brand.name, "cleantake");
  assert.equal(film.brand.theme, "light");
  assert.equal(film.brand.tokens.titleUnderline, "#E4F222");
  assert.equal(film.brand.tokens.displayFont, "Roobert", "fonts are inherited from the organization");
  assert.equal(film.brand.tokens.footerLine, "A Remotely product");
  assert.match(film.brand.tokens.audience, /Product managers/);
  assert.equal(film.voice.default, "sarah");
  assert.equal(film.voice.id, "EXAVITQu4vr4xnSDxMaL");
  assert.match(film.voice.rules, /Name no competitors/);
  assert.match(film.cta.target, /claude plugin update cleantake@cleantake/);

  const [{ voice_json: ownVoice }] = await sql`SELECT b.voice_json FROM repo_brands b JOIN repositories r ON r.id = b.repository_id WHERE r.full_name = 'remotely-works/cleantake'`;
  await upsertRepoBrand(sql, "org_remotely_works", "remotely-works/cleantake", { voice_json: { ...ownVoice, default: "a voice nobody listed" } });
  assert.equal((await rendererBrand(sql, "remotely-works/cleantake")).voice.id, null);
  await upsertRepoBrand(sql, "org_remotely_works", "remotely-works/cleantake", { voice_json: ownVoice });

  assert.deepEqual(await rendererBrand(sql, "remotely-works/internal-docs"), { repo: null, brand: null });
  assert.deepEqual(await rendererBrand(sql, "another-owner/cleantake"), { repo: null, brand: null });
  await assert.rejects(rendererBrand(sql, "not a repository"), { status: 400 });
  await assert.rejects(rendererBrand(sql, null), { status: 400 });
});

test('private cuts keep their sources, reject stale writes and restore without losing history', async () => {
  const { saveCut, getCut, uploadPart } = await import('../lib/projects.mjs');
  const ctx = { org_id: 'org_remotely_works', user_id: 'user_remotely_admin', upload: 'a'.repeat(32) };
  async function asset(bytes) {
    const digest = sha256(bytes);
    await uploadPart(ctx, digest, bytes);
    return { sha256: digest, parts: [digest] };
  }
  const draft = { title: 'Launch', command: 'python render.py', video: await asset(Buffer.from('0000ftypisom')), source: await asset(Buffer.from('PK\x03\x04source')) };
  await assert.rejects(saveCut(sql, ctx, { ...draft, source: { ...draft.source, sha256: '0'.repeat(64) } }), /checksum/);
  const first = await saveCut(sql, ctx, draft);
  await assert.rejects(getCut(sql, { org_id: 'different' }, first.id), { status: 404 });
  const second = await saveCut(sql, ctx, { ...draft, parent: first.id, command: 'python revised.py' });
  assert.equal(first.project, second.project);
  await assert.rejects(saveCut(sql, ctx, { ...draft, parent: first.id }), { status: 409 });
  const restored = await saveCut(sql, ctx, { parent: second.id, restore: first.id });
  assert.equal((await getCut(sql, ctx, restored.id)).audit_json.command, draft.command);
  assert.equal((await getCut(sql, ctx, second.id)).audit_json.command, 'python revised.py');
  assert.equal(restored.version, 3);
});
