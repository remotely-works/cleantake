-- CleanTake Cloud multi-tenant schema (EE)
CREATE TABLE IF NOT EXISTS orgs (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  github_org TEXT,
  github_installation_id BIGINT,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  subscription_status TEXT NOT NULL DEFAULT 'active',
  seat_limit INTEGER NOT NULL DEFAULT 25,
  monthly_spend_cap_cents INTEGER NOT NULL DEFAULT 50000,
  retention_days INTEGER NOT NULL DEFAULT 90,
  slack_channel_id TEXT,
  slack_channel_name TEXT DEFAULT '#video-pr-updates',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  avatar_url TEXT,
  github_id TEXT UNIQUE,
  google_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS memberships (
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'creator', 'reviewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  client TEXT NOT NULL DEFAULT 'web',
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS device_codes (
  device_code_hash TEXT PRIMARY KEY,
  user_code TEXT NOT NULL UNIQUE,
  client TEXT NOT NULL DEFAULT 'cleantake-cli',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied', 'expired')),
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  org_id TEXT REFERENCES orgs(id) ON DELETE SET NULL,
  issued_token TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS org_brands (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL UNIQUE REFERENCES orgs(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  theme_default TEXT NOT NULL DEFAULT 'light',
  tokens_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  voice_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  cta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  policy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS repositories (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  name TEXT NOT NULL,
  default_branch TEXT NOT NULL DEFAULT 'main',
  is_private BOOLEAN NOT NULL DEFAULT TRUE,
  connected BOOLEAN NOT NULL DEFAULT TRUE,
  pr_videos_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  storyboard_auto_update BOOLEAN NOT NULL DEFAULT FALSE,
  slack_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  slack_channel_override TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, full_name)
);
CREATE INDEX IF NOT EXISTS idx_repositories_org ON repositories(org_id);

CREATE TABLE IF NOT EXISTS repo_brands (
  id TEXT PRIMARY KEY,
  repository_id TEXT NOT NULL UNIQUE REFERENCES repositories(id) ON DELETE CASCADE,
  name TEXT,
  theme_default TEXT,
  tokens_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  voice_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  cta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  policy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS storyboard_blobs (
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  sha256 TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'image/png',
  byte_size INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, sha256)
);

CREATE TABLE IF NOT EXISTS storyboards (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  repository_id TEXT REFERENCES repositories(id) ON DELETE SET NULL,
  slug TEXT NOT NULL,
  app_name TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'Web',
  latest_version_number INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, slug)
);

CREATE TABLE IF NOT EXISTS storyboard_versions (
  id TEXT PRIMARY KEY,
  storyboard_id TEXT NOT NULL REFERENCES storyboards(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  parent_version_id TEXT REFERENCES storyboard_versions(id) ON DELETE SET NULL,
  commit_sha TEXT,
  pr_number INTEGER,
  manifest_json JSONB NOT NULL,
  screens_json JSONB NOT NULL,
  selected_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  diff_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (storyboard_id, version_number)
);
CREATE INDEX IF NOT EXISTS idx_storyboard_versions_sb ON storyboard_versions(storyboard_id, version_number DESC);

CREATE TABLE IF NOT EXISTS storyboard_comments (
  id TEXT PRIMARY KEY,
  storyboard_id TEXT NOT NULL REFERENCES storyboards(id) ON DELETE CASCADE,
  version_id TEXT NOT NULL REFERENCES storyboard_versions(id) ON DELETE CASCADE,
  screen_id TEXT NOT NULL,
  author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL DEFAULT 'Reviewer',
  body TEXT NOT NULL,
  x DOUBLE PRECISION,
  y DOUBLE PRECISION,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS render_jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  repository_id TEXT REFERENCES repositories(id) ON DELETE SET NULL,
  storyboard_version_id TEXT REFERENCES storyboard_versions(id) ON DELETE SET NULL,
  batch_id TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  candidate TEXT NOT NULL DEFAULT 'a',
  quality TEXT NOT NULL DEFAULT 'draft',
  scale DOUBLE PRECISION NOT NULL DEFAULT 1,
  resolution TEXT,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  pr_number INTEGER,
  pr_title TEXT,
  pr_url TEXT,
  pr_author TEXT,
  head_sha TEXT,
  output_storage_key TEXT,
  output_sha256 TEXT,
  thumbnail_storage_key TEXT,
  thumbnail_sha256 TEXT,
  duration_seconds DOUBLE PRECISION,
  width INTEGER,
  height INTEGER,
  audit_json JSONB,
  slack_message_ts TEXT,
  slack_channel_id TEXT,
  error TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_render_jobs_org ON render_jobs(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_render_jobs_pr ON render_jobs(repository_id, pr_number, head_sha);

CREATE TABLE IF NOT EXISTS review_comments (
  id TEXT PRIMARY KEY,
  render_job_id TEXT NOT NULL REFERENCES render_jobs(id) ON DELETE CASCADE,
  author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL DEFAULT 'Reviewer',
  timestamp_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usage_events (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  repository_id TEXT REFERENCES repositories(id) ON DELETE SET NULL,
  render_job_id TEXT REFERENCES render_jobs(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('voice', 'plan', 'render', 'figcraft')),
  units DOUBLE PRECISION NOT NULL DEFAULT 0,
  unit_type TEXT NOT NULL,
  estimated_cost_cents INTEGER NOT NULL DEFAULT 0,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_usage_events_org_month ON usage_events(org_id, created_at DESC);
