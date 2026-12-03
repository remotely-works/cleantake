import { createSession, newId } from "./auth.mjs";
import { checkSpendCap } from "./billing.mjs";
import { createInstallationToken } from "./github-app.mjs";
import { pushStoryboardVersion, storeStoryboardBlob } from "./storyboards.mjs";

export const MAP_MODEL = "anthropic/claude-sonnet-5.5";
export const MAP_DEADLINE_MINUTES = 45;

const ACTIVE = ["queued", "running"];

function fail(message, status) {
  return Object.assign(new Error(message), { status });
}

async function findRepo(sql, orgId, repoIdOrName) {
  const [repo] = await sql`
    SELECT r.*, o.github_installation_id, o.slug AS org_slug
    FROM repositories r
    JOIN orgs o ON o.id = r.org_id
    WHERE r.org_id = ${orgId} AND (r.id = ${repoIdOrName} OR r.full_name = ${repoIdOrName})
    LIMIT 1
  `;
  if (!repo) throw fail(`Repository ${repoIdOrName} is not in this organization.`, 404);
  return repo;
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
 * Queue a cloud storyboard mapping job for one GitHub App-connected repository and hand it to the worker.
 *
 * The worker receives a read-only installation token scoped to that repository and a one-hour session
 * token for the metered `/v1/plan` proxy. An active job for the same repository is returned instead of
 * starting a second one.
 */
export async function startStoryboardMap(sql, ctx, repoIdOrName, { origin = "", mintToken = createInstallationToken, fetchImpl = fetch } = {}) {
  const repo = await findRepo(sql, ctx.org_id, repoIdOrName);
  if (repo.connection_mode !== "github_app" || !repo.github_installation_id) {
    throw fail(`${repo.full_name} needs GitHub App access to be mapped; per-repo webhooks cannot read code.`, 409);
  }
  const [active] = await sql`
    SELECT * FROM storyboard_map_jobs
    WHERE repository_id = ${repo.id} AND status = ANY(${ACTIVE})
      AND created_at > NOW() - (${MAP_DEADLINE_MINUTES} * INTERVAL '1 minute')
    ORDER BY created_at DESC
    LIMIT 1
  `;
  if (active) return active;

  const workerUrl = process.env.WORKER_URL?.replace(/\/+$/, "");
  if (!workerUrl) throw fail("Cloud worker is not configured (missing WORKER_URL).", 503);
  await checkSpendCap(sql, ctx.org_id);

  const githubToken = await mintToken(repo.github_installation_id, {
    repositories: [repo.name],
    permissions: { contents: "read", metadata: "read" },
  });
  const session = await createSession(sql, { userId: ctx.user_id, orgId: ctx.org_id, client: "storyboard-map", ttlDays: 1 / 24 });
  const jobId = newId("map");
  const [job] = await sql`
    INSERT INTO storyboard_map_jobs (id, org_id, repository_id, status, session_id, created_by)
    VALUES (${jobId}, ${ctx.org_id}, ${repo.id}, 'queued', ${session.id}, ${ctx.user_id || null})
    RETURNING *
  `;

  const res = await fetchImpl(`${workerUrl}/map`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.WORKER_SECRET ? { Authorization: `Bearer ${process.env.WORKER_SECRET}` } : {}),
    },
    body: JSON.stringify({
      job_id: jobId,
      repository: repo.full_name,
      branch: repo.default_branch || "main",
      github_token: githubToken,
      api_url: origin,
      api_token: session.token,
      model: MAP_MODEL,
      deadline_minutes: MAP_DEADLINE_MINUTES - 5,
    }),
  }).catch((error) => ({ ok: false, status: 0, text: async () => error.message }));
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200);
    await finishJob(sql, jobId, { status: "failed", error: `Worker rejected the job (${res.status}): ${detail}` });
    throw fail(`Cloud worker rejected the mapping job (${res.status}).`, 502);
  }
  const [running] = await sql`UPDATE storyboard_map_jobs SET status = 'running', updated_at = NOW() WHERE id = ${jobId} RETURNING *`;
  return running || job;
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

/** Store one capture the worker rendered for an active mapping job. Returns `{ sha256 }`. */
export async function storeMapCapture(sql, jobId, raw, filename) {
  const job = await loadJob(sql, jobId);
  if (!ACTIVE.includes(job.status)) throw fail(`Mapping job ${jobId} is ${job.status}.`, 409);
  if (!raw?.length) throw fail("Capture body is empty.", 400);
  if (raw.length > 4 * 1024 * 1024) throw fail("Capture exceeds 4 MB.", 413);
  const blob = await storeStoryboardBlob(sql, job.org_id, raw, filename);
  return { sha256: blob.sha256 };
}

/**
 * Finish a mapping job from the worker callback: either record its error, or publish the mapped
 * screens as the next storyboard version for the repository.
 */
export async function completeStoryboardMap(sql, jobId, body, { origin }) {
  const job = await loadJob(sql, jobId);
  if (!ACTIVE.includes(job.status)) return { job, storyboard: null };
  if (body?.error) {
    return { job: await finishJob(sql, jobId, { status: "failed", error: String(body.error).slice(0, 1000), commitSha: body.commit_sha }), storyboard: null };
  }
  try {
    const storyboard = await pushStoryboardVersion(
      sql,
      { org_id: job.org_id, user_id: job.created_by, org_slug: job.org_slug },
      { manifest: { ...body.manifest, repository: job.repo_full_name }, captures: body.captures, repositoryFullName: job.repo_full_name, commitSha: body.commit_sha || null, origin },
    );
    const done = await finishJob(sql, jobId, {
      status: "completed",
      commitSha: body.commit_sha,
      storyboardId: storyboard.id,
      versionNumber: storyboard.version_number,
    });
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
