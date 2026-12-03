import { newId } from "./auth.mjs";

export async function listOrgRepos(sql, orgId, { includeDisconnected = false } = {}) {
  if (includeDisconnected) {
    return sql`
      SELECT r.*,
             rb.name AS brand_override_name,
             sb.id AS storyboard_id,
             sb.latest_version_number AS storyboard_version,
             mj.id AS map_job_id,
             CASE WHEN mj.status IN ('queued', 'running') AND mj.created_at < NOW() - INTERVAL '45 minutes' THEN 'failed' ELSE mj.status END AS map_status,
             CASE WHEN mj.status IN ('queued', 'running') AND mj.created_at < NOW() - INTERVAL '45 minutes' THEN 'The mapping worker did not report back within 45 minutes.' ELSE mj.error END AS map_error
      FROM repositories r
      LEFT JOIN repo_brands rb ON rb.repository_id = r.id
      LEFT JOIN storyboards sb ON sb.repository_id = r.id
      LEFT JOIN LATERAL (
        SELECT id, status, error, created_at FROM storyboard_map_jobs
        WHERE repository_id = r.id ORDER BY created_at DESC LIMIT 1
      ) mj ON TRUE
      WHERE r.org_id = ${orgId}
      ORDER BY
        CASE r.connection_mode WHEN 'github_app' THEN 0 WHEN 'repo_webhook' THEN 1 ELSE 2 END,
        r.pr_videos_enabled DESC,
        r.full_name ASC
    `;
  }
  return sql`
    SELECT r.*,
           rb.name AS brand_override_name,
           sb.id AS storyboard_id,
           sb.latest_version_number AS storyboard_version,
           mj.id AS map_job_id,
           CASE WHEN mj.status IN ('queued', 'running') AND mj.created_at < NOW() - INTERVAL '45 minutes' THEN 'failed' ELSE mj.status END AS map_status,
           CASE WHEN mj.status IN ('queued', 'running') AND mj.created_at < NOW() - INTERVAL '45 minutes' THEN 'The mapping worker did not report back within 45 minutes.' ELSE mj.error END AS map_error
    FROM repositories r
    LEFT JOIN repo_brands rb ON rb.repository_id = r.id
    LEFT JOIN storyboards sb ON sb.repository_id = r.id
    LEFT JOIN LATERAL (
      SELECT id, status, error, created_at FROM storyboard_map_jobs
      WHERE repository_id = r.id ORDER BY created_at DESC LIMIT 1
    ) mj ON TRUE
    WHERE r.org_id = ${orgId}
      AND r.connection_mode IN ('github_app', 'repo_webhook')
    ORDER BY
      r.pr_videos_enabled DESC,
      r.full_name ASC
  `;
}

/**
 * Sync repositories accessible via a GitHub App installation (either all org repos or a chosen subset).
 * Newly discovered repos default to `pr_videos_enabled = false`, `storyboard_auto_update = false`,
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
          pr_videos_enabled, storyboard_auto_update, slack_notifications_enabled
        ) VALUES (
          ${id}, ${orgId}, ${fullName}, ${name}, ${defaultBranch}, ${isPrivate}, TRUE, 'github_app',
          FALSE, FALSE, FALSE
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
        SET connection_mode = 'none', pr_videos_enabled = FALSE, storyboard_auto_update = FALSE, slack_notifications_enabled = FALSE, updated_at = NOW()
        WHERE org_id = ${orgId}
          AND connection_mode = 'github_app'
          AND NOT (full_name = ANY(${syncedNames}))
        RETURNING full_name
      `
    : await sql`
        UPDATE repositories
        SET connection_mode = 'none', pr_videos_enabled = FALSE, storyboard_auto_update = FALSE, slack_notifications_enabled = FALSE, updated_at = NOW()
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
      pr_videos_enabled, storyboard_auto_update, slack_notifications_enabled
    ) VALUES (
      ${id}, ${orgId}, ${clean}, ${name}, 'main', TRUE, TRUE, 'repo_webhook', ${webhookId},
      ${Boolean(enablePrVideos)}, TRUE, TRUE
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

  const prVideos = patch.pr_videos_enabled !== undefined ? Boolean(patch.pr_videos_enabled) : existing.pr_videos_enabled;
  const sbAuto = patch.storyboard_auto_update !== undefined ? Boolean(patch.storyboard_auto_update) : existing.storyboard_auto_update;
  const slackOn = patch.slack_notifications_enabled !== undefined ? Boolean(patch.slack_notifications_enabled) : existing.slack_notifications_enabled;
  const connected = patch.connected !== undefined ? Boolean(patch.connected) : existing.connected;
  const channelOverride = patch.slack_channel_override !== undefined
    ? (patch.slack_channel_override ? String(patch.slack_channel_override).trim() : null)
    : existing.slack_channel_override;

  const [saved] = await sql`
    UPDATE repositories
    SET pr_videos_enabled = ${prVideos},
        storyboard_auto_update = ${sbAuto},
        slack_notifications_enabled = ${slackOn},
        connected = ${connected},
        slack_channel_override = ${channelOverride},
        updated_at = NOW()
    WHERE id = ${existing.id}
    RETURNING *
  `;
  return saved;
}
