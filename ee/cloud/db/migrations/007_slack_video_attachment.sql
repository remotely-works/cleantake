ALTER TABLE render_jobs
  ADD COLUMN slack_video_sha256 TEXT,
  ADD COLUMN slack_pending_file_id TEXT;
