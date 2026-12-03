import { createHash } from "node:crypto";
import path from "node:path";
import { createSession, newId } from "./auth.mjs";
import { checkSpendCap } from "./billing.mjs";
import { createInstallationToken, fetchPullRequestFiles } from "./github-app.mjs";
import { getObject, putObject } from "./storage.mjs";
import { pushStoryboardVersion, storeStoryboardBlob } from "./storyboards.mjs";

export const MAP_MODEL = "anthropic/claude-sonnet-5.5";
export const MAP_DEADLINE_MINUTES = 45;

const ACTIVE = ["queued", "running"];
const GLOBAL_STYLE_FILE = /(^|\/)(tailwind\.config\.[cm]?[jt]s|theme\.[cm]?[jt]s|tokens?\.(s?css|json|[cm]?[jt]s)|globals?\.s?css|app\.s?css|variables\.s?css)$/i;
const MAX_PR_FILES_IN_TASK = 300;
const ROUTE_PATH = /[\w@.[\]()+-]+(?:\/[\w@.[\]()+-]+)*\.[a-z0-9]+/gi;

function fail(message, status) {
  return Object.assign(new Error(message), { status });
}

const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const sourceKey = (orgId, sha) => `orgs/${orgId}/map-sources/${sha.slice(0, 2)}/${sha}.html`;

/**
 * Return the ids of mapped screens a set of changed files can affect.
 *
 * A screen is affected when a changed file is one of the file paths in its route text, sits in the same
 * directory as one of them, or is named after
 * one of its components. A change to a global style file (Tailwind config, theme, tokens, global CSS)
 * affects every screen.
 */
export function affectedScreenIds(screens, changedFiles) {
  const files = changedFiles.map(String);
  if (files.some((file) => GLOBAL_STYLE_FILE.test(file))) return screens.map((s) => s.id);
  const fileStems = new Set(files.map((file) => normalize(path.basename(file).replace(/(\.[a-z0-9]+)+$/i, ""))));
  const fileDirs = new Set(files.map((file) => path.dirname(file)));
  return screens
    .filter((screen) => {
      const routeFiles = (String(screen.route || "").match(ROUTE_PATH) || []).map((p) => p.replace(/^\((?![^/]*\))/, "").replace(/^\/+/, ""));
      if (routeFiles.some((route) => files.includes(route) || (path.dirname(route) !== "." && fileDirs.has(path.dirname(route))))) return true;
      return (screen.components || []).some((name) => normalize(name).length > 2 && fileStems.has(normalize(name)));
    })
    .map((s) => s.id);
}

async function finishJob(sql, jobId, patch) {
  const [job] = await sql`
    UPDATE storyboard_map_jobs
    SET status = ${patch.status},
        error = ${patch.error ?? null},
        commit_sha = COALESCE(${patch.commitSha ?? null}, commit_sha),
        storyboard_id = COALESCE(${patch.storyboardId ?? null}, storyboard_id),
        version_number = COALESCE(${patch.versionNumber ?? null}, version_number),
        updated_at = NOW()
    WHERE id = ${jobId}
    RETURNING *
  `;
  if (job?.session_id) await sql`UPDATE sessions SET revoked_at = NOW() WHERE id = ${job.session_id} AND revoked_at IS NULL`;
  return job;
}

/**
 * Refresh the mapped screens a merged pull request touched.
 *
 * Does nothing unless the repository has Auto Storyboard on, GitHub App access, and an existing storyboard.
 * Screens the PR did not touch cost nothing; touched screens are rebuilt by the cloud worker with a read-only
 * token scoped to the repository and a one-hour session for the metered `/v1/plan` proxy.
 */
export async function refreshStoryboardForMergedPr(sql, payload, {
  origin = "",
  listPrFiles = fetchPullRequestFiles,
  mintToken = createInstallationToken,
  fetchImpl = fetch,
} = {}) {
  const pr = payload?.pull_request;
  const fullName = payload?.repository?.full_name;
  if (payload?.action !== "closed" || !pr?.merged) return { ignored: true, reason: "pull request was not merged" };
  const [repo] = await sql`
    SELECT r.*, o.github_installation_id
    FROM repositories r JOIN orgs o ON o.id = r.org_id
    WHERE r.full_name = ${fullName}
    LIMIT 1
  `;
  if (!repo) return { ignored: true, reason: `repository ${fullName} is not connected` };
  if (!repo.storyboard_auto_update) return { ignored: true, reason: `Auto Storyboard is off for ${fullName}` };
  if (repo.connection_mode !== "github_app" || !repo.github_installation_id) return { ignored: true, reason: `${fullName} needs GitHub App access to refresh storyboards` };
  const [storyboard] = await sql`
    SELECT s.id, v.version_number, v.manifest_json, v.screens_json, v.created_by
    FROM storyboards s
    JOIN storyboard_versions v ON v.storyboard_id = s.id AND v.version_number = s.latest_version_number
    WHERE s.repository_id = ${repo.id}
    ORDER BY s.updated_at DESC
    LIMIT 1
  `;
  if (!storyboard) return { ignored: true, reason: `${fullName} has no storyboard yet` };

  const changedFiles = await listPrFiles(repo.github_installation_id, fullName, pr.number);
  const refreshIds = affectedScreenIds(storyboard.screens_json, changedFiles);
  if (!refreshIds.length) return { refreshed: false, reason: "no mapped screen is affected", changed_files: changedFiles.length };

  const [active] = await sql`
    SELECT id FROM storyboard_map_jobs
    WHERE repository_id = ${repo.id} AND status = ANY(${ACTIVE})
      AND created_at > NOW() - (${MAP_DEADLINE_MINUTES} * INTERVAL '1 minute')
    LIMIT 1
  `;
  if (active) return { refreshed: false, reason: "a storyboard refresh is already running", job_id: active.id };

  const workerUrl = process.env.WORKER_URL?.replace(/\/+$/, "");
  if (!workerUrl) throw fail("Cloud worker is not configured (missing WORKER_URL).", 503);
  await checkSpendCap(sql, repo.org_id);

  const [owner] = await sql`
    SELECT user_id FROM memberships
    WHERE org_id = ${repo.org_id}
    ORDER BY (user_id = ${storyboard.created_by || ""}) DESC, (role = 'admin') DESC, user_id
    LIMIT 1
  `;
  if (!owner) throw fail(`Organization for ${fullName} has no members to bill the refresh to.`, 409);
  const githubToken = await mintToken(repo.github_installation_id, { repositories: [repo.name], permissions: { contents: "read", metadata: "read" } });
  const session = await createSession(sql, { userId: owner.user_id, orgId: repo.org_id, client: "storyboard-refresh", ttlDays: 1 / 24 });
  const jobId = newId("map");
  await sql`
    INSERT INTO storyboard_map_jobs (id, org_id, repository_id, status, session_id, created_by, mode, pr_number, base_version_number, refresh_ids)
    VALUES (${jobId}, ${repo.org_id}, ${repo.id}, 'queued', ${session.id}, ${owner.user_id}, 'refresh', ${pr.number}, ${storyboard.version_number}, ${sql.json(refreshIds)})
  `;

  const screens = [];
  for (const screen of storyboard.screens_json.filter((s) => refreshIds.includes(s.id))) {
    const html = screen.source_sha256 ? (await getObject(sourceKey(repo.org_id, screen.source_sha256)).catch(() => null))?.toString("utf8") : null;
    screens.push({ id: screen.id, title: screen.title, flow: screen.flow, route: screen.route, components: screen.components || [], ...(html ? { html } : {}) });
  }
  const manifest = storyboard.manifest_json || {};
  const res = await fetchImpl(`${workerUrl}/map`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.WORKER_SECRET ? { Authorization: `Bearer ${process.env.WORKER_SECRET}` } : {}),
    },
    body: JSON.stringify({
      job_id: jobId,
      repository: fullName,
      branch: repo.default_branch || "main",
      github_token: githubToken,
      api_url: origin,
      api_token: session.token,
      model: MAP_MODEL,
      deadline_minutes: MAP_DEADLINE_MINUTES - 5,
      base: { app: manifest.app || repo.name, platform: manifest.platform || "Web", device: manifest.device || null, screens },
      pr: { number: pr.number, title: pr.title || "", files: changedFiles.slice(0, MAX_PR_FILES_IN_TASK), total_files: changedFiles.length },
    }),
  }).catch((error) => ({ ok: false, status: 0, text: async () => error.message }));
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200);
    await finishJob(sql, jobId, { status: "failed", error: `Worker rejected the job (${res.status}): ${detail}` });
    throw fail(`Cloud worker rejected the storyboard refresh (${res.status}).`, 502);
  }
  await sql`UPDATE storyboard_map_jobs SET status = 'running', updated_at = NOW() WHERE id = ${jobId}`;
  return { refreshed: true, job_id: jobId, screens: refreshIds };
}

async function loadJob(sql, jobId) {
  const [job] = await sql`
    SELECT j.*, r.full_name AS repo_full_name, o.slug AS org_slug
    FROM storyboard_map_jobs j
    JOIN repositories r ON r.id = j.repository_id
    JOIN orgs o ON o.id = j.org_id
    WHERE j.id = ${jobId}
    LIMIT 1
  `;
  if (!job) throw fail("Storyboard mapping job not found.", 404);
  return job;
}

/**
 * Store one file the worker produced for an active job: a PNG/JPEG/WebP/SVG capture goes into the
 * storyboard blob store, an `.html` reconstruction source goes into private storage. Returns `{ sha256 }`.
 */
export async function storeMapCapture(sql, jobId, raw, filename) {
  const job = await loadJob(sql, jobId);
  if (!ACTIVE.includes(job.status)) throw fail(`Mapping job ${jobId} is ${job.status}.`, 409);
  if (!raw?.length) throw fail("Capture body is empty.", 400);
  if (raw.length > 4 * 1024 * 1024) throw fail("Capture exceeds 4 MB.", 413);
  if (path.extname(filename).toLowerCase() === ".html") {
    const sha = createHash("sha256").update(raw).digest("hex");
    await putObject(sourceKey(job.org_id, sha), raw, "text/plain; charset=utf-8");
    return { sha256: sha };
  }
  const blob = await storeStoryboardBlob(sql, job.org_id, raw, filename);
  return { sha256: blob.sha256 };
}

/**
 * Finish a refresh job from the worker callback: record its error, or publish the next storyboard version
 * with the rebuilt screens replaced and every other screen carried over unchanged.
 */
export async function completeStoryboardMap(sql, jobId, body, { origin }) {
  const job = await loadJob(sql, jobId);
  if (!ACTIVE.includes(job.status)) return { job, storyboard: null };
  if (body?.error) {
    return { job: await finishJob(sql, jobId, { status: "failed", error: String(body.error).slice(0, 1000), commitSha: body.commit_sha }), storyboard: null };
  }
  try {
    const [base] = await sql`
      SELECT v.manifest_json, v.screens_json
      FROM storyboard_versions v JOIN storyboards s ON s.id = v.storyboard_id
      WHERE s.repository_id = ${job.repository_id} AND v.version_number = ${job.base_version_number}
      ORDER BY s.updated_at DESC
      LIMIT 1
    `;
    if (!base) throw fail(`Base storyboard version v${job.base_version_number} is gone.`, 409);
    const allowed = new Set(job.refresh_ids || []);
    const rebuilt = new Map((body.screens || []).filter((s) => allowed.has(s.id)).map((s) => [s.id, s]));
    const captureById = new Map((body.captures || []).filter((c) => rebuilt.has(c.id)).map((c) => [c.id, c]));
    const screens = base.screens_json.map((prev) => {
      const next = rebuilt.get(prev.id);
      return next && captureById.has(prev.id)
        ? { id: prev.id, title: next.title || prev.title, flow: next.flow || prev.flow, route: next.route || prev.route, components: next.components || prev.components || [] }
        : { id: prev.id, title: prev.title, flow: prev.flow, route: prev.route, components: prev.components || [] };
    });
    const captures = base.screens_json.map((prev) => captureById.get(prev.id) || {
      id: prev.id, filename: prev.file, sha256: prev.sha256,
      ...(prev.anchors ? { anchors: prev.anchors } : {}),
      ...(prev.source_sha256 ? { source_sha256: prev.source_sha256 } : {}),
    });
    const storyboard = await pushStoryboardVersion(
      sql,
      { org_id: job.org_id, user_id: job.created_by, org_slug: job.org_slug },
      { manifest: { ...base.manifest_json, repository: job.repo_full_name, screens }, captures, repositoryFullName: job.repo_full_name, commitSha: body.commit_sha || null, prNumber: job.pr_number, origin },
    );
    const done = await finishJob(sql, jobId, { status: "completed", commitSha: body.commit_sha, storyboardId: storyboard.id, versionNumber: storyboard.version_number });
    return { job: done, storyboard };
  } catch (error) {
    await finishJob(sql, jobId, { status: "failed", error: error.message.slice(0, 1000), commitSha: body.commit_sha });
    throw error;
  }
}

/** Return one org's mapping job with the storyboard URL once it has completed. */
export async function getStoryboardMap(sql, orgId, jobId, { origin }) {
  const job = await loadJob(sql, jobId);
  if (job.org_id !== orgId) throw fail("Storyboard mapping job not found.", 404);
  const { session_id: _sessionId, ...visible } = job;
  return {
    ...visible,
    storyboard_url: job.storyboard_id ? `${origin}/${job.org_slug}/storyboards/${job.storyboard_id}` : null,
  };
}
