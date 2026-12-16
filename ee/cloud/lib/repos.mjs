import { newId } from "./auth.mjs";

export async function listOrgRepos(sql, orgId, { includeDisconnected = false } = {}) {
  if (includeDisconnected) {
    return sql`
      SELECT r.*, rb.name AS brand_override_name
      FROM repositories r
      LEFT JOIN repo_brands rb ON rb.repository_id = r.id
      WHERE r.org_id = ${orgId}
      ORDER BY
        CASE r.connection_mode WHEN 'github_app' THEN 0 WHEN 'repo_webhook' THEN 1 ELSE 2 END,
        r.pr_videos_enabled DESC,
        r.full_name ASC
    `;
  }
  return sql`
    SELECT r.*, rb.name AS brand_override_name
    FROM repositories r
    LEFT JOIN repo_brands rb ON rb.repository_id = r.id
    WHERE r.org_id = ${orgId}
      AND r.connection_mode IN ('github_app', 'repo_webhook')
    ORDER BY
      r.pr_videos_enabled DESC,
      r.full_name ASC
  `;
}

/**
 * Sync repositories accessible via a GitHub App installation (either all org repos or a chosen subset).
 * Newly discovered repos default to `pr_videos_enabled = false`,
 * and `slack_notifications_enabled = false`. Repos previously connected via `github_app` that are no
 * longer in the installation subset revert to `connection_mode = 'none'` without deleting history.
 */
export async function syncOrgRepos(sql, orgId, githubRepos, { installationScope = null } = {}) {
  const added = [];
  const updated = [];
  const syncedNames = [];

  for (const item of githubRepos) {
    const fullName = item.full_name || `${item.owner?.login}/${item.name}`;
    const name = item.name || fullName.split("/").pop();
    const defaultBranch = item.default_branch || "main";
    const isPrivate = item.private !== false;
    syncedNames.push(fullName);

    const [existing] = await sql`
      SELECT id FROM repositories WHERE org_id = ${orgId} AND full_name = ${fullName} LIMIT 1
    `;
    if (existing) {
      await sql`
        UPDATE repositories
        SET default_branch = ${defaultBranch},
            is_private = ${isPrivate},
            connected = TRUE,
            connection_mode = 'github_app',
            updated_at = NOW()
        WHERE id = ${existing.id}
      `;
      updated.push(fullName);
    } else {
      const id = newId("repo");
      await sql`
        INSERT INTO repositories (
          id, org_id, full_name, name, default_branch, is_private, connected, connection_mode,
          pr_videos_enabled, slack_notifications_enabled
        ) VALUES (
          ${id}, ${orgId}, ${fullName}, ${name}, ${defaultBranch}, ${isPrivate}, TRUE, 'github_app',
          FALSE, FALSE
        )
      `;
      added.push(fullName);
    }
  }

  // Mark any previously github_app-connected repos no longer in the selected subset as 'none'
  // and disable automated triggers on disconnected repos.
  const disconnectedRows = syncedNames.length
    ? await sql`
        UPDATE repositories
        SET connection_mode = 'none', pr_videos_enabled = FALSE, slack_notifications_enabled = FALSE, updated_at = NOW()
        WHERE org_id = ${orgId}
          AND connection_mode = 'github_app'
          AND NOT (full_name = ANY(${syncedNames}))
        RETURNING full_name
      `
    : await sql`
        UPDATE repositories
        SET connection_mode = 'none', pr_videos_enabled = FALSE, slack_notifications_enabled = FALSE, updated_at = NOW()
        WHERE org_id = ${orgId} AND connection_mode = 'github_app'
        RETURNING full_name
      `;

  if (installationScope) {
    await sql`UPDATE orgs SET installation_scope = ${installationScope}, updated_at = NOW() WHERE id = ${orgId}`;
  }

  return {
    added,
    updated,
    disconnected: disconnectedRows.map((r) => r.full_name),
    total: added.length + updated.length,
    installation_scope: installationScope,
  };
}

/**
 * Connect a single repository via per-repo webhook (for repo admins who do not have org-owner rights
 * to install the org-wide GitHub App).
 */
export async function connectRepoWebhook(sql, orgId, fullName, { webhookId = null, enablePrVideos = true } = {}) {
  const clean = String(fullName || "").trim();
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(clean)) {
    throw Object.assign(new Error("Repository must be in owner/repo format (e.g. remotely-works/cleantake)."), { status: 400 });
  }
  const name = clean.split("/")[1];
  const [existing] = await sql`
    SELECT * FROM repositories WHERE org_id = ${orgId} AND full_name = ${clean} LIMIT 1
  `;
  if (existing) {
    const [saved] = await sql`
      UPDATE repositories
      SET connected = TRUE,
          connection_mode = 'repo_webhook',
          github_webhook_id = COALESCE(${webhookId}, github_webhook_id),
          pr_videos_enabled = ${enablePrVideos ? true : existing.pr_videos_enabled},
          updated_at = NOW()
      WHERE id = ${existing.id}
      RETURNING *
    `;
    return saved;
  }
  const id = newId("repo");
  const [created] = await sql`
    INSERT INTO repositories (
      id, org_id, full_name, name, default_branch, is_private, connected, connection_mode, github_webhook_id,
      pr_videos_enabled, slack_notifications_enabled
    ) VALUES (
      ${id}, ${orgId}, ${clean}, ${name}, 'main', TRUE, TRUE, 'repo_webhook', ${webhookId},
      ${Boolean(enablePrVideos)}, TRUE
    )
    RETURNING *
  `;
  return created;
}

export async function updateRepoSettings(sql, orgId, repoIdOrName, patch) {
  const [existing] = await sql`
    SELECT * FROM repositories
    WHERE org_id = ${orgId} AND (id = ${repoIdOrName} OR full_name = ${repoIdOrName} OR name = ${repoIdOrName})
    LIMIT 1
  `;
  if (!existing) throw Object.assign(new Error("Repository not found in this organization."), { status: 404 });

  const changes = {};
  for (const key of ["pr_videos_enabled", "slack_notifications_enabled", "connected"]) {
    if (patch[key] !== undefined) changes[key] = Boolean(patch[key]);
  }
  if (patch.video_frequency !== undefined) {
    if (!["pr_open", "pr_merge", "daily", "weekly"].includes(patch.video_frequency)) {
      throw Object.assign(new Error("Choose PR open, PR merge, daily or weekly."), { status: 400 });
    }
    changes.video_frequency = patch.video_frequency;
  }
  if (patch.video_time_utc !== undefined) {
    if (typeof patch.video_time_utc !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(patch.video_time_utc)) {
      throw Object.assign(new Error("Enter a UTC time in HH:MM format."), { status: 400 });
    }
    changes.video_time_utc = patch.video_time_utc;
  }
  if (patch.slack_channel_override !== undefined) {
    const channel = patch.slack_channel_override ?? "";
    if (typeof channel !== "string" || (channel.trim() && !/^[CG][A-Z0-9]{8,31}$/.test(channel.trim()))) {
      throw Object.assign(new Error("Enter a Slack channel ID such as C0123456789, or leave it blank for the default."), { status: 400 });
    }
    changes.slack_channel_override = channel.trim() || null;
  }
  if (!Object.keys(changes).length) return existing;
  const [saved] = await sql`
    UPDATE repositories
    SET ${sql(changes)}, updated_at = NOW()
    WHERE id = ${existing.id} AND org_id = ${orgId}
    RETURNING *
  `;
  return saved;
}
