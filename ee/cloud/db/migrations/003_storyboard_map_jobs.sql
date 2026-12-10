CREATE TABLE IF NOT EXISTS storyboard_map_jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  repository_id TEXT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  commit_sha TEXT,
  storyboard_id TEXT REFERENCES storyboards(id) ON DELETE SET NULL,
  version_number INTEGER,
  error TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_storyboard_map_jobs_repo ON storyboard_map_jobs(repository_id, created_at DESC);
