-- Track real GitHub connection status per repository (org-wide app, selected-repo app, or per-repo webhook)
ALTER TABLE repositories
  ADD COLUMN IF NOT EXISTS connection_mode TEXT NOT NULL DEFAULT 'none'
    CHECK (connection_mode IN ('none', 'github_app', 'repo_webhook')),
  ADD COLUMN IF NOT EXISTS github_webhook_id BIGINT;

ALTER TABLE orgs
  ADD COLUMN IF NOT EXISTS installation_scope TEXT;
