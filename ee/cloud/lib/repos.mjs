import { newId } from "./auth.mjs";

export async function listOrgRepos(sql, orgId, { includeDisconnected = false } = {}) {
  return sql`
    SELECT r.*, rb.name AS brand_override_name
    FROM repositories r
    LEFT JOIN repo_brands rb ON rb.repository_id = r.id
    WHERE r.org_id = ${orgId}
      AND (${includeDisconnected} OR (r.connection_mode = 'github_app' AND r.connected))
    ORDER BY r.connected DESC, r.pr_videos_enabled DESC, r.full_name ASC
  `;
}

/** Reconcile a complete GitHub App selection. Removed repositories keep their IDs and history, but lose automatic delivery. */
export async function syncOrgRepos(sql, orgId, githubRepos, { installationScope = null } = {}) {
  const added = [];
  const updated = [];
  const existing = await sql`SELECT id, full_name FROM repositories WHERE org_id = ${orgId}`;
  const ids = new Map(existing.map(row => [row.full_name.toLowerCase(), row.id]));
  const selected = githubRepos.map(item => {
    const fullName = item.full_name;
    const id = ids.get(fullName.toLowerCase());
    (id ? updated : added).push(fullName);
    return {
      id: id ?? newId("repo"), org_id: orgId, full_name: fullName, name: item.name || fullName.split("/")[1],
      default_branch: item.default_branch || "main", is_private: item.private !== false,
      connected: true, connection_mode: "github_app", pr_videos_enabled: false, slack_notifications_enabled: false,
    };
  });
  if (selected.length) {
    await sql`
      INSERT INTO repositories ${sql(selected)}
      ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name, name = EXCLUDED.name, default_branch = EXCLUDED.default_branch,
        is_private = EXCLUDED.is_private, connected = TRUE, connection_mode = 'github_app', updated_at = NOW()
      WHERE repositories.org_id = EXCLUDED.org_id`;
  }
  const disconnected = await sql`
    UPDATE repositories
    SET connection_mode = 'none', connected = FALSE, pr_videos_enabled = FALSE,
        slack_notifications_enabled = FALSE, updated_at = NOW()
    WHERE org_id = ${orgId} AND connection_mode = 'github_app'
      AND NOT (id = ANY(${selected.map(repo => repo.id)}::text[]))
    RETURNING full_name`;
  return {
    added, updated, disconnected: disconnected.map(row => row.full_name),
    total: selected.length, installation_scope: installationScope,
  };
}

export async function updateRepoSettings(sql, orgId, repoIdOrName, patch) {
  if (patch.connected !== undefined || patch.connection_mode !== undefined) {
    throw Object.assign(new Error("Manage repository access in the CleanTake Cloud GitHub App."), { status: 400 });
  }
  const [existing] = await sql`
    SELECT * FROM repositories
    WHERE org_id = ${orgId} AND connected AND connection_mode = 'github_app'
      AND (id = ${repoIdOrName} OR full_name = ${repoIdOrName} OR name = ${repoIdOrName})
    LIMIT 1
  `;
  if (!existing) throw Object.assign(new Error("Repository is not connected through the GitHub App."), { status: 404 });

  const changes = {};
  for (const key of ["pr_videos_enabled", "slack_notifications_enabled"]) {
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
  if (patch.slack_channel_name_override !== undefined && patch.slack_channel_override === undefined) {
    throw Object.assign(new Error("Include the channel ID when saving the channel name."), { status: 400 });
  }
  if (patch.slack_channel_override !== undefined) {
    const channel = patch.slack_channel_override ?? "";
    if (typeof channel !== "string" || (channel.trim() && !/^[CG][A-Z0-9]{8,31}$/.test(channel.trim()))) {
      throw Object.assign(new Error("Enter a Slack channel ID such as C0123456789."), { status: 400 });
    }
    const id = channel.trim() || null;
    const name = patch.slack_channel_name_override;
    if (name != null) {
      if (!id || typeof name !== "string" || !/^#?[a-z0-9_-]{1,80}$/.test(name.trim())) {
        throw Object.assign(new Error("Enter the channel ID and a channel name such as #video-pr-updates."), { status: 400 });
      }
      changes.slack_channel_name_override = `#${name.trim().replace(/^#/, "")}`;
    } else {
      changes.slack_channel_name_override = id && id === existing.slack_channel_override ? existing.slack_channel_name_override : null;
    }
    changes.slack_channel_override = id;
  }
  if (!Object.keys(changes).length) return existing;
  const [saved] = await sql`
    UPDATE repositories
    SET ${sql(changes)}, updated_at = NOW()
    WHERE id = ${existing.id} AND org_id = ${orgId} AND connected AND connection_mode = 'github_app'
    RETURNING *
  `;
  if (!saved) throw Object.assign(new Error("Repository is no longer connected."), { status: 409 });
  return saved;
}
