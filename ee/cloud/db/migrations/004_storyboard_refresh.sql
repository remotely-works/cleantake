ALTER TABLE storyboard_map_jobs
  ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'full' CHECK (mode IN ('full', 'refresh')),
  ADD COLUMN IF NOT EXISTS pr_number INTEGER,
  ADD COLUMN IF NOT EXISTS base_version_number INTEGER,
  ADD COLUMN IF NOT EXISTS refresh_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
