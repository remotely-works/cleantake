WITH retiring AS (
  SELECT r.id, r.connection_mode = 'repo_webhook' AND o.slug = 'remotely-works'
    AND o.github_org = 'remotely-works' AND r.full_name = 'remotely-works/select-mage' AS keep_preferences
  FROM repositories r JOIN orgs o ON o.id = r.org_id
  WHERE r.connection_mode <> 'github_app'
)
UPDATE repositories r
SET connection_mode = 'none', connected = FALSE, github_webhook_id = NULL,
    pr_videos_enabled = r.pr_videos_enabled AND retiring.keep_preferences IS TRUE,
    slack_notifications_enabled = r.slack_notifications_enabled AND retiring.keep_preferences IS TRUE,
    updated_at = NOW()
FROM retiring WHERE r.id = retiring.id;

ALTER TABLE repositories
  ALTER COLUMN connected SET DEFAULT FALSE,
  ADD CONSTRAINT repositories_app_only CHECK (connection_mode IN ('none', 'github_app'));
