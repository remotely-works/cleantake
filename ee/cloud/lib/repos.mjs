import { newId } from "./auth.mjs";

export async function listOrgRepos(sql, orgId) {
  return sql`
    SELECT r.*,
           rb.name AS brand_override_name,
           sb.id AS storyboard_id,
           sb.latest_version_number AS storyboard_version
    FROM repositories r
    LEFT JOIN repo_brands rb ON rb.repository_id = r.id
    LEFT JOIN storyboards sb ON sb.repository_id = r.id
    WHERE r.org_id = ${orgId}
    ORDER BY r.pr_videos_enabled DESC, r.full_name ASC
  `;
}

/**
 * Sync all repositories from a GitHub org / installation into the org catalog.
 * Newly discovered repos default to `pr_videos_enabled = false`, `storyboard_auto_update = false`,
 * and `slack_notifications_enabled = false` so admins explicitly opt in per repo.
 */
export async function syncOrgRepos(sql, orgId, githubRepos) {
  const added = [];
  const updated = [];
  for (const item of githubRepos) {
    const fullName = item.full_name || `${item.owner?.login}/${item.name}`;
    const name = item.name || fullName.split("/").pop();
    const defaultBranch = item.default_branch || "main";
    const isPrivate = item.private !== false;
    const [existing] = await sql`
      SELECT id FROM repositories WHERE org_id = ${orgId} AND full_name = ${fullName} LIMIT 1
    `;
    if (existing) {
      await sql`
        UPDATE repositories
        SET default_branch = ${defaultBranch}, is_private = ${isPrivate}, connected = TRUE, updated_at = NOW()
        WHERE id = ${existing.id}
      `;
      updated.push(fullName);
    } else {
      const id = newId("repo");
      await sql`
        INSERT INTO repositories (
          id, org_id, full_name, name, default_branch, is_private, connected,
          pr_videos_enabled, storyboard_auto_update, slack_notifications_enabled
        ) VALUES (
          ${id}, ${orgId}, ${fullName}, ${name}, ${defaultBranch}, ${isPrivate}, TRUE,
          FALSE, FALSE, FALSE
        )
      `;
      added.push(fullName);
    }
  }
  return { added, updated, total: added.length + updated.length };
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
