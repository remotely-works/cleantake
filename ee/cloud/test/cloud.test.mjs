import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const storageDir = mkdtempSync(path.join(tmpdir(), "cleantake-cloud-blobs-"));
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || "postgres://localhost:5432/cleantake_cloud_test";
process.env.LOCAL_STORAGE_DIR = storageDir;
process.env.ELEVENLABS_API_KEY = "test_el_key";
process.env.OPENROUTER_API_KEY = "test_or_key";
process.env.SLACK_BOT_TOKEN = "xoxb-test-token";
process.env.SLACK_DEFAULT_CHANNEL_ID = "C_VIDEO_PR_UPDATES";

const { getSql, closeSql } = await import("../db/client.mjs");
const { seedDatabase } = await import("../db/seed.mjs");
const { startDeviceFlow, approveDeviceCode, pollDeviceToken, requireAuth, createSession, upsertOAuthUser } = await import("../lib/auth.mjs");
const { resolveOrgConfig } = await import("../lib/brand.mjs");
const { listOrgRepos, syncOrgRepos, updateRepoSettings, connectRepoWebhook } = await import("../lib/repos.mjs");
const { pushStoryboardVersion, pullStoryboardVersion, updateStoryboardSelection, getStoryboardWithVersions } = await import("../lib/storyboards.mjs");
const { applyStripeEvent, checkSpendCap, orgUsageSummary } = await import("../lib/billing.mjs");
const { proxyNarrate, proxyPlan } = await import("../lib/proxies.mjs");
const { completeRenderJob, handleGithubPrWebhook } = await import("../lib/renders.mjs");
const { handleInstallationWebhook } = await import("../lib/org-sync.mjs");
const { affectedScreenIds, refreshStoryboardForMergedPr, storeMapCapture, completeStoryboardMap, getStoryboardMap } = await import("../lib/storyboard-maps.mjs");

const sql = getSql();
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

test.before(async () => {
  await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await seedDatabase(sql);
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
  assert(repos.every((r) => r.pr_videos_enabled && r.storyboard_auto_update && r.slack_notifications_enabled));

  // Org default brand (Remotely)
  const orgCfg = await resolveOrgConfig(sql, "org_remotely_works");
  assert.equal(orgCfg.brand.name, "remotely");
  assert.equal(orgCfg.brand.tokens.displayFont, "Roobert");
  assert.equal(orgCfg.brand.tokens.titleUnderline, "#E4F222");

  // Repo override (Hindsight) inherits Roobert/footer from Remotely while overriding accent/ground/CTA
  const hsCfg = await resolveOrgConfig(sql, "org_remotely_works", "remotely-works/hindsight");
  assert.equal(hsCfg.brand.name, "hindsight");
  assert.equal(hsCfg.brand.inheritedFrom, "remotely");
  assert.equal(hsCfg.brand.tokens.displayFont, "Roobert");
  assert.equal(hsCfg.brand.tokens.footerLine, "A Remotely product");
  assert.equal(hsCfg.brand.tokens.accent, "#6E56CF");
  assert.equal(hsCfg.brand.tokens.ground, "#F6F6F4");
  assert.equal(hsCfg.cta.target, "hindsight update");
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

  // OAuth creator user blocked from admin role
  const { userId, orgId } = await upsertOAuthUser(sql, { email: "dev@remotely.works", name: "Dev", githubId: "gh_999" });
  const devSess = await createSession(sql, { userId, orgId, client: "web" });
  const devReq = new Request("http://127.0.0.1/v1/org/repos", { headers: { Authorization: `Bearer ${devSess.token}` } });
  await assert.rejects(requireAuth(devReq, { minRole: "admin", sql }), /Forbidden/);
  const creatorCtx = await requireAuth(devReq, { minRole: "creator", sql });
  assert.equal(creatorCtx.role, "creator");
});

test("3. Syncing new org repos defaults pr_videos_enabled=false and PR webhook respects per-repo toggles", async () => {
  const synced = await syncOrgRepos(sql, "org_remotely_works", [
    { full_name: "remotely-works/hindsight", name: "hindsight", private: true },
    { full_name: "remotely-works/internal-docs", name: "internal-docs", private: true },
  ], { installationScope: "selected" });
  assert.deepEqual(synced.added, ["remotely-works/internal-docs"]);
  assert.deepEqual(synced.updated, ["remotely-works/hindsight"]);

  // Per-repo webhook connection works independently of GitHub App subset sync
  const hooked = await connectRepoWebhook(sql, "org_remotely_works", "remotely-works/cleantake", { webhookId: 991 });
  assert.equal(hooked.connection_mode, "repo_webhook");
  // Subsequent selected-subset app sync does NOT disconnect a repo_webhook repo
  const subset2 = await syncOrgRepos(sql, "org_remotely_works", [
    { full_name: "remotely-works/hindsight", name: "hindsight", private: true },
  ], { installationScope: "selected" });
  assert.deepEqual(subset2.disconnected, ["remotely-works/internal-docs"]);
  const afterSubset = await listOrgRepos(sql, "org_remotely_works", { includeDisconnected: true });
  assert.equal(afterSubset.find((r) => r.full_name === "remotely-works/cleantake").connection_mode, "repo_webhook");
  assert.equal(afterSubset.find((r) => r.full_name === "remotely-works/hindsight").connection_mode, "github_app");
  assert.equal(afterSubset.find((r) => r.full_name === "remotely-works/internal-docs").connection_mode, "none");
  const connectedOnly = await listOrgRepos(sql, "org_remotely_works");
  assert(!connectedOnly.some((r) => r.full_name === "remotely-works/internal-docs"), "default listOrgRepos hides unconnected repos");

  // PR on disabled repo is cleanly ignored
  const ignored = await handleGithubPrWebhook(sql, {
    action: "opened",
    repository: { full_name: "remotely-works/internal-docs" },
    pull_request: { number: 12, title: "Fix typo", html_url: "https://github.com/remotely-works/internal-docs/pull/12", head: { sha: "aaaa1111" }, user: { login: "jan" } },
  }, { origin: "http://127.0.0.1:5300" });
  assert.equal(ignored.ignored, true);
  assert.match(ignored.reason, /pr_videos_enabled is off/);

  // Toggle it on, then verify PR webhook queues cleanly
  const toggled = await updateRepoSettings(sql, "org_remotely_works", "remotely-works/internal-docs", { pr_videos_enabled: true });
  assert.equal(toggled.pr_videos_enabled, true);

  // PR on active hindsight repo queues once and deduplicates on retry
  const prPayload = {
    action: "opened",
    repository: { full_name: "remotely-works/hindsight" },
    pull_request: { number: 599, title: "Live three-card view", html_url: "https://github.com/remotely-works/hindsight/pull/599", head: { sha: "beef1234" }, user: { login: "jesus" } },
  };
  const queued = await handleGithubPrWebhook(sql, prPayload, { origin: "http://127.0.0.1:5300" });
  assert.equal(queued.queued, true);
  assert.equal(queued.storyboard_auto_update, true);
  const dup = await handleGithubPrWebhook(sql, prPayload, { origin: "http://127.0.0.1:5300" });
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.job_id, queued.job_id);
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
  const [job] = await sql`SELECT id FROM render_jobs WHERE pr_number = 599 LIMIT 1`;
  const slackCalls = [];
  const fakeSlackFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    slackCalls.push({ url, body });
    return new Response(JSON.stringify({ ok: true, ts: "1764600000.000100", channel: body.channel }), { status: 200 });
  };
  const completed1 = await completeRenderJob(sql, job.id, {
    videoBuffer: Buffer.from("mp4-v1"),
    thumbnailBuffer: Buffer.from("jpg-v1"),
    durationSeconds: 32,
    width: 1920,
    height: 1080,
    origin: "http://127.0.0.1:5300",
  }, fakeSlackFetch);
  assert.equal(completed1.slack.skipped, false);
  assert.equal(slackCalls[0].url, "https://slack.com/api/chat.postMessage");
  assert.equal(slackCalls[0].body.channel, "C_VIDEO_PR_UPDATES");

  const completed2 = await completeRenderJob(sql, job.id, {
    videoBuffer: Buffer.from("mp4-v2"),
    thumbnailBuffer: Buffer.from("jpg-v2"),
    durationSeconds: 32,
    origin: "http://127.0.0.1:5300",
  }, fakeSlackFetch);
  assert.equal(completed2.slack.updated, true);
  assert.equal(slackCalls[1].url, "https://slack.com/api/chat.update");
  assert.equal(slackCalls[1].body.ts, "1764600000.000100");

  // Usage summary reflects voice + plan + render events
  const summary = await orgUsageSummary(sql, "org_remotely_works");
  assert.equal(summary.seat_price_usd, 20);
  assert(summary.monthly_spent_cents > 0);
  assert(summary.by_kind.some((k) => k.kind === "voice"));
  assert(summary.by_kind.some((k) => k.kind === "plan"));
  assert(summary.by_kind.some((k) => k.kind === "render"));

  // Stripe subscription canceled webhook blocks further paid usage (402)
  await applyStripeEvent(sql, { type: "checkout.session.completed", data: { object: { client_reference_id: "org_remotely_works", customer: "cus_1", subscription: "sub_1" } } });
  await applyStripeEvent(sql, { type: "customer.subscription.deleted", data: { object: { id: "sub_1" } } });
  await assert.rejects(checkSpendCap(sql, "org_remotely_works"), /canceled/);
});

test("6. GitHub installation webhooks resync approved repos and uninstall keeps repo webhooks", async () => {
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
  assert(afterUninstall.every((r) => r.connection_mode === "repo_webhook"), "only per-repo webhooks survive an uninstall");
  assert(afterUninstall.some((r) => r.full_name === "remotely-works/cleantake"));
  const [org] = await sql`SELECT github_installation_id FROM orgs WHERE id = 'org_remotely_works'`;
  assert.equal(org.github_installation_id, null);
});

test("7. Affected screens follow route files, route folders, component names, and global styles", () => {
  const screens = [
    { id: "01-home", route: "src/routes/+page.svelte", components: ["Hero"] },
    { id: "02-desk", route: "/desks", components: ["DeskTable", "ui"] },
    { id: "03-cards", route: "src/routes/cards/+page.svelte", components: [] },
  ];
  assert.deepEqual(affectedScreenIds(screens, ["README.md", "server/api.ts"]), []);
  assert.deepEqual(affectedScreenIds(screens, ["src/routes/+page.svelte"]), ["01-home"]);
  assert.deepEqual(affectedScreenIds(screens, ["src/routes/cards/+page.server.ts"]), ["03-cards"]);
  assert.deepEqual(affectedScreenIds(screens, ["src/lib/desk-table.tsx"]), ["02-desk"]);
  assert.deepEqual(affectedScreenIds(screens, ["src/lib/ui.ts"]), [], "component names of two letters never match");
  assert.deepEqual(affectedScreenIds(screens, ["tailwind.config.ts"]), ["01-home", "02-desk", "03-cards"]);
  const prose = [
    { id: "a", route: "website/src/routes/+page.svelte (Hero, HeroOutcome)", components: [] },
    { id: "b", route: "/home (platform/app/src/home/CustomerHome.tsx)", components: [] },
    { id: "c", route: "src/routes/welcome/+page.svelte, src/lib/components/SignIn.svelte", components: [] },
    { id: "d", route: "README.md#install", components: [] },
    { id: "e", route: "apps/web/src/routes/r/[repo]/overview/+page.svelte", components: [] },
    { id: "f", route: "app/(marketing)/pricing/page.tsx", components: [] },
  ];
  assert.deepEqual(affectedScreenIds(prose, ["app/(marketing)/pricing/layout.tsx"]), ["f"]);
  assert.deepEqual(affectedScreenIds(prose, ["website/src/routes/+layout.svelte"]), ["a"]);
  assert.deepEqual(affectedScreenIds(prose, ["platform/app/src/home/ThingsToDo.tsx"]), ["b"]);
  assert.deepEqual(affectedScreenIds(prose, ["src/lib/components/SignIn.svelte"]), ["c"]);
  assert.deepEqual(affectedScreenIds(prose, ["README.md"]), ["d"]);
  assert.deepEqual(affectedScreenIds(prose, ["docs/README.md"]), []);
  assert.deepEqual(affectedScreenIds(prose, ["apps/web/src/routes/r/[repo]/overview/+page.ts"]), ["e"]);
});

test("8. Merged PRs refresh only touched screens and publish a version that keeps the rest", async () => {
  process.env.WORKER_URL = "https://worker.test";
  await sql`UPDATE orgs SET github_installation_id = 4242, subscription_status = 'active' WHERE id = 'org_remotely_works'`;
  await syncOrgRepos(sql, "org_remotely_works", [{ full_name: "remotely-works/ai-readiness", name: "ai-readiness", private: true, default_branch: "main" }]);
  const [user] = await sql`SELECT user_id FROM memberships WHERE org_id = 'org_remotely_works' ORDER BY user_id LIMIT 1`;
  const ctx = { org_id: "org_remotely_works", user_id: user.user_id, org_slug: "remotely-works" };
  const png = (n) => Buffer.from(`89504e470d0a1a0a0000000d4948445${n}`, "hex");
  const v1 = await pushStoryboardVersion(sql, ctx, {
    manifest: { app: "AI Readiness", repository: "remotely-works/ai-readiness", platform: "Web", device: { kind: "mac", width: 1280, height: 800 }, screens: [
      { id: "01-home", title: "1. Home", flow: "Lands.", route: "app/page.tsx", components: ["Hero"] },
      { id: "02-score", title: "2. Score", flow: "Sees the score.", route: "app/score/page.tsx", components: ["ScoreCard"] },
    ] },
    captures: [
      { id: "01-home", filename: "01-home.png", content_base64: png(1).toString("base64"), anchors: { cta: { x: 0.1, y: 0.1, w: 0.1, h: 0.1 } } },
      { id: "02-score", filename: "02-score.png", content_base64: png(2).toString("base64") },
    ],
    origin: "https://app.test",
  });

  const merged = (number, files) => ({
    payload: { action: "closed", repository: { full_name: "remotely-works/ai-readiness" }, pull_request: { number, title: `PR ${number}`, merged: true } },
    deps: { origin: "https://app.test", listPrFiles: async () => files, mintToken: async () => "ghs_scoped", fetchImpl: async (url, init) => { dispatched.push({ url, body: JSON.parse(init.body) }); return new Response("{}", { status: 202 }); } },
  });
  const dispatched = [];

  let run = merged(10, ["app/score/ScoreCard.tsx"]);
  assert.match((await refreshStoryboardForMergedPr(sql, run.payload, run.deps)).reason, /Auto Storyboard is off/);
  await updateRepoSettings(sql, "org_remotely_works", "remotely-works/ai-readiness", { storyboard_auto_update: true });
  assert.equal((await refreshStoryboardForMergedPr(sql, { ...run.payload, pull_request: { ...run.payload.pull_request, merged: false } }, run.deps)).ignored, true);

  run = merged(11, ["docs/README.md"]);
  const untouched = await refreshStoryboardForMergedPr(sql, run.payload, run.deps);
  assert.equal(untouched.refreshed, false);
  assert.equal(dispatched.length, 0, "no worker call and no model spend when no mapped screen changed");

  run = merged(12, ["app/score/ScoreCard.tsx"]);
  const started = await refreshStoryboardForMergedPr(sql, run.payload, run.deps);
  assert.deepEqual(started.screens, ["02-score"]);
  assert.equal(dispatched[0].url, "https://worker.test/map");
  assert.deepEqual(dispatched[0].body.base.screens.map((s) => s.id), ["02-score"]);
  assert.deepEqual(dispatched[0].body.pr, { number: 12, title: "PR 12", files: ["app/score/ScoreCard.tsx"], total_files: 1 });
  assert.equal(dispatched[0].body.base.device.width, 1280);
  const session = dispatched[0].body.api_token;
  assert.equal((await requireAuth(new Request("https://app.test", { headers: { authorization: `Bearer ${session}` } }), { minRole: "creator", sql })).org_id, "org_remotely_works");
  assert.equal((await refreshStoryboardForMergedPr(sql, merged(13, ["app/score/ScoreCard.tsx"]).payload, run.deps)).reason, "a storyboard refresh is already running");

  const jobId = started.job_id;
  const newShot = png(3);
  const { sha256: shotSha } = await storeMapCapture(sql, jobId, newShot, "02-score.png");
  const { sha256: htmlSha } = await storeMapCapture(sql, jobId, Buffer.from("<html>score</html>"), "02-score.html");
  const done = await completeStoryboardMap(sql, jobId, {
    commit_sha: "def456",
    screens: [{ id: "02-score", title: "2. Score", flow: "Sees the new score card.", route: "app/score/page.tsx", components: ["ScoreCard"] }, { id: "99-extra", title: "x", flow: "x", route: "x" }],
    captures: [{ id: "02-score", filename: "02-score.png", sha256: shotSha, source_sha256: htmlSha }, { id: "99-extra", filename: "x.png", sha256: shotSha }],
  }, { origin: "https://app.test" });
  assert.equal(done.job.status, "completed");
  assert.equal(done.storyboard.id, v1.id);
  assert.equal(done.storyboard.version_number, v1.version_number + 1);
  assert.deepEqual(done.storyboard.diff_summary.updated, ["02-score"]);
  assert.deepEqual(done.storyboard.diff_summary.unchanged, ["01-home"]);
  const { version } = await getStoryboardWithVersions(sql, "org_remotely_works", v1.id);
  assert.equal(version.pr_number, 12);
  assert.deepEqual(version.screens_json.map((s) => s.id), ["01-home", "02-score"], "the agent cannot add screens");
  assert.equal(version.screens_json[0].anchors.cta.x, 0.1);
  assert.equal(version.screens_json[1].flow, "Sees the new score card.");
  assert.equal(version.screens_json[1].source_sha256, htmlSha);
  await assert.rejects(requireAuth(new Request("https://app.test", { headers: { authorization: `Bearer ${session}` } }), { sql }), /Unauthorized/);
  const status = await getStoryboardMap(sql, "org_remotely_works", jobId, { origin: "https://app.test" });
  assert.equal(status.storyboard_url, done.storyboard.url);
  assert.equal(status.session_id, undefined);

  run = merged(14, ["app/page.tsx"]);
  const second = await refreshStoryboardForMergedPr(sql, run.payload, run.deps);
  assert.equal(dispatched.at(-1).body.base.screens[0].html, undefined, "screens mapped locally have no HTML source yet");
  const failed = await completeStoryboardMap(sql, second.job_id, { error: "clone failed" }, { origin: "https://app.test" });
  assert.equal(failed.job.status, "failed");
  await assert.rejects(storeMapCapture(sql, second.job_id, newShot, "x.png"), /is failed/);

  run = merged(15, ["app/score/ScoreCard.tsx"]);
  await refreshStoryboardForMergedPr(sql, run.payload, run.deps);
  assert.equal(dispatched.at(-1).body.base.screens[0].html, "<html>score</html>", "refresh starts from the stored HTML source");
  delete process.env.WORKER_URL;
});
