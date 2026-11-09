import "./environment.mjs";
import assert from "node:assert/strict";
import { Pool } from "pg";

const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:5292";
const headers = {
  "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0",
};
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const assets = [];
const members = [];
const links = [];
const checks = [];
function pass(name) {
  checks.push(name);
  console.log("PASS", name);
}
async function request(
  path,
  method = "GET",
  body,
  status = 200,
  extraHeaders = {},
) {
  const response = await fetch(origin + path, {
    method,
    headers: {
      ...headers,
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...extraHeaders,
    },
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
    status,
    `${method} ${path}: ${JSON.stringify(data)}`,
  );
  return { data, response };
}
async function api(...args) {
  return (await request(...args)).data;
}
function audioFile() {
  const rate = 8000,
    samples = rate * 2,
    buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF");
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++)
    buffer.writeInt16LE(
      Math.round(Math.sin((i * 440 * 2 * Math.PI) / rate) * 14000),
      44 + i * 2,
    );
  return buffer;
}
async function upload(versionOf) {
  const form = new FormData();
  form.append(
    "file",
    new Blob([audioFile()], { type: "audio/wav" }),
    "workflow-test.wav",
  );
  if (versionOf) form.append("versionOf", versionOf);
  const result = await api("/api/upload", "POST", form);
  if (!versionOf) assets.push(result.asset.id);
  return result;
}

try {
  const reviewer = await api("/api/members", "POST", {
    name: "Workflow Reviewer",
    email: "workflow-reviewer@example.invalid",
    role: "Reviewer",
  });
  const stranger = await api("/api/members", "POST", {
    name: "Other Reviewer",
    email: "workflow-other@example.invalid",
    role: "Reviewer",
  });
  members.push(reviewer.id, stranger.id);
  const source = await upload();
  assert.equal(source.version.duration, 2);
  assert(source.version.audioWaveform?.url);
  const wave = await fetch(origin + source.version.audioWaveform.url, {
    headers,
  });
  assert.equal(wave.headers.get("content-type"), "image/png");
  assert.equal(
    Buffer.from(await wave.arrayBuffer())
      .subarray(1, 4)
      .toString(),
    "PNG",
  );
  pass("Audio upload probes duration and generates a real waveform PNG");

  await api(`/api/versions/${source.version.id}/review`, "PATCH", {
    reviewerId: reviewer.id,
    dueAt: "2000-01-01T00:00:00Z",
  });
  await api(
    `/api/versions/${source.version.id}/review`,
    "PATCH",
    { status: "approved" },
    403,
    {
      "x-flask-member": stranger.id,
    },
  );
  await api(
    `/api/versions/${source.version.id}`,
    "PATCH",
    { review: { status: "approved" } },
    400,
  );
  const approved = await api(
    `/api/versions/${source.version.id}/review`,
    "PATCH",
    { status: "approved", note: "Audio checked" },
    200,
    { "x-flask-member": reviewer.id },
  );
  assert.equal(approved.review.history.length, 2);
  assert.equal(approved.review.history[1].actorId, reviewer.id);
  const overwrite = await fetch(
    origin + `/api/files/${source.version.file.key}`,
    { method: "PUT", headers, body: audioFile() },
  );
  assert.equal(overwrite.status, 409);
  await api(
    `/api/versions/${source.version.id}`,
    "PATCH",
    { file: { ...source.version.file, key: "replacement.wav" } },
    409,
  );
  const next = await upload(source.asset.id);
  assert.equal(next.version.review.status, "needs_review");
  assert.equal(next.version.review.reviewerId, reviewer.id);
  const snapshot = await api("/api/state");
  assert.equal(
    snapshot.versions.find((value) => value.id === source.version.id).review
      .status,
    "approved",
  );
  assert(
    snapshot.inbox.some(
      (value) =>
        value.memberId === reviewer.id &&
        value.versionId === next.version.id &&
        value.kind === "version",
    ),
  );
  pass(
    "Version approvals preserve history, enforce reviewer roles, and reset on new versions",
  );

  const note = await api("/api/feedback", "POST", {
    versionId: next.version.id,
    body: "@Workflow_Reviewer tighten this pause",
    timestamp: 0.2,
    endTimestamp: 1.1,
  });
  await api(
    "/api/feedback",
    "POST",
    { versionId: next.version.id, body: "Reply to reviewer", replyTo: note.id },
    200,
    { "x-flask-member": reviewer.id },
  );
  const notices = (await api("/api/state")).inbox;
  const mention = notices.find(
    (value) =>
      value.kind === "mention" &&
      value.feedbackId === note.id &&
      value.memberId === reviewer.id,
  );
  assert(mention);
  assert(
    notices.some(
      (value) => value.kind === "reply" && value.memberId === "john",
    ),
  );
  await api(`/api/inbox/${mention.id}`, "PATCH", { read: true }, 403);
  const read = await api(
    `/api/inbox/${mention.id}`,
    "PATCH",
    { read: true },
    200,
    {
      "x-flask-member": reviewer.id,
    },
  );
  assert(read.readAt);
  await api(`/api/inbox/${mention.id}`, "PATCH", { read: false }, 200, {
    "x-flask-member": reviewer.id,
  });
  pass("Mentions, replies, new versions and per-member unread state persist");

  const final = await upload(source.asset.id);

  const protectedLink = await api("/api/share-links", "POST", {
    assetId: source.asset.id,
    name: "Protected pinned",
    versionId: source.version.id,
    password: "test-passphrase",
    allowComments: true,
  });
  const publicLink = await api("/api/share-links", "POST", {
    assetId: source.asset.id,
    name: "Public latest",
    allowComments: false,
    allowDownload: true,
  });
  const expiredLink = await api("/api/share-links", "POST", {
    assetId: source.asset.id,
    expiresAt: "2000-01-01",
  });
  links.push(protectedLink.id, publicLink.id, expiredLink.id);
  assert.equal("passwordHash" in protectedLink, false);
  assert.equal("sessionKey" in protectedLink, false);
  assert.equal(
    JSON.stringify((await api("/api/state")).shareLinks).includes(
      "passwordHash",
    ),
    false,
  );
  await api(`/api/shares/${protectedLink.id}/view`, "GET", undefined, 401);
  await api(
    `/api/shares/${protectedLink.id}/unlock`,
    "POST",
    { password: "wrong" },
    401,
  );
  const unlocked = await request(
    `/api/shares/${protectedLink.id}/unlock`,
    "POST",
    {
      password: "test-passphrase",
    },
  );
  const cookie = unlocked.response.headers.get("set-cookie").split(";")[0];
  const view = await api(
    `/api/shares/${protectedLink.id}/view`,
    "GET",
    undefined,
    200,
    { cookie },
  );
  assert.equal(view.version.id, source.version.id);
  assert.equal("notes" in view.version, false);
  const media = await fetch(origin + view.version.file.url, {
    headers: { ...headers, cookie, Range: "bytes=0-43" },
  });
  assert.equal(media.status, 206);
  assert.equal((await media.arrayBuffer()).byteLength, 44);
  await api(
    `/api/shares/${protectedLink.id}/media?slot=original&download=audio.wav`,
    "GET",
    undefined,
    403,
    { cookie },
  );
  await api(
    `/api/shares/${protectedLink.id}/feedback`,
    "POST",
    { body: "Locked out" },
    401,
  );
  await api(
    `/api/shares/${protectedLink.id}/feedback`,
    "POST",
    {
      name: "Client",
      body: "Please tighten the opening",
      timestamp: 0.1,
      endTimestamp: 0.8,
    },
    200,
    { cookie },
  );
  await api(
    `/api/shares/${publicLink.id}/feedback`,
    "POST",
    { body: "No comments" },
    403,
  );
  assert.equal(
    (await api(`/api/shares/${publicLink.id}/view`)).version.id,
    final.version.id,
  );
  await api(`/api/shares/${expiredLink.id}/view`, "GET", undefined, 410);
  await api(`/api/share-links/${protectedLink.id}`, "PATCH", {
    password: "replacement",
  });
  await api(`/api/shares/${protectedLink.id}/view`, "GET", undefined, 401, {
    cookie,
  });
  await api(`/api/share-links/${protectedLink.id}`, "PATCH", { revoked: true });
  await api(`/api/shares/${protectedLink.id}/media`, "GET", undefined, 410, {
    cookie,
  });
  assert.equal(
    (await api(`/api/shares/${publicLink.id}/view`)).version.id,
    final.version.id,
  );
  pass(
    "Independent links enforce passphrases, session rotation, expiry, revocation, version policy, comments and downloads",
  );

  if (process.env.PLAYWRIGHT_MODULE) {
    const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
    });
    try {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 900 },
        userAgent: headers["User-Agent"],
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${origin}/a/${final.version.id}?pin=1`);
      await page
        .getByRole("button", { name: "Needs review", exact: true })
        .click();
      await page.getByLabel("Assigned reviewer").selectOption("john");
      await page
        .getByRole("button", { name: "Request review", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Approve this version", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Close", exact: true })
        .last()
        .click();
      await page
        .getByRole("button", { name: "Approved", exact: true })
        .waitFor();
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await page.waitForFunction(
        () => document.querySelector("audio")?.currentTime > 0.2,
      );
      await page.getByRole("slider", { name: "Audio waveform seek" }).fill("1");
      assert(await page.locator(".audio-waveform").isVisible());
      await page.goto(origin + "/inbox");
      await page.getByLabel("Current reviewer").selectOption(reviewer.id);
      await page.getByRole("button", { name: "Unread", exact: true }).click();
      await page
        .getByText("You were mentioned in feedback", { exact: true })
        .waitFor();
      await page.goto(`${origin}/a/rEBLB`);
      await page.getByLabel("Review zoom").selectOption("2");
      assert(await page.locator(".review-minimap").isVisible());
      await page.getByRole("button", { name: "Pan", exact: true }).click();
      const box = await page.locator(".media-fit").first().boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(
        box.x + box.width / 2 + 40,
        box.y + box.height / 2 + 20,
      );
      await page.mouse.up();
      const transformed = await page
        .locator(".media-fit")
        .first()
        .getAttribute("style");
      assert(transformed.includes("scale(2)"));
      assert(!transformed.includes("translate(0%, 0%)"));
      await page.getByRole("button", { name: "Reset", exact: true }).click();
      assert.equal(await page.locator(".review-minimap").count(), 0);
      await page.goto(`${origin}/s/${publicLink.id}`);
      await page.locator("audio").waitFor();
      assert.equal(await page.getByLabel("Shared feedback").count(), 0);
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
      assert.deepEqual(errors, []);
      pass(
        "Browser: approval, audio playback/seek, inbox, zoom/pan/reset, shared review and responsive layout",
      );
    } finally {
      await browser.close();
    }
  }
  console.log(`${checks.length} workflow checks passed`);
} finally {
  await pool.query(
    "DELETE FROM records WHERE id=ANY($1::text[]) OR (kind=ANY($2::text[]) AND (data->>'assetId'=ANY($3::text[]) OR data->>'versionId' IN (SELECT id FROM records WHERE kind='versions' AND data->>'assetId'=ANY($3::text[]))))",
    [
      [...assets, ...members, ...links],
      ["versions", "feedback", "activity", "inbox", "shareLinks"],
      assets,
    ],
  );
  await pool.end();
}
