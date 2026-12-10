ALTER TABLE render_jobs ADD COLUMN renderer_job_id TEXT UNIQUE;

UPDATE render_jobs
SET status = 'failed',
    error = 'The previous GitHub webhook recorded this PR without dispatching a render.',
    updated_at = now()
WHERE status = 'queued'
  AND repository_id IS NOT NULL AND pr_number IS NOT NULL AND head_sha IS NOT NULL
  AND batch_id = 'pr-' || pr_number::text || '-' || left(head_sha, 8)
  AND source_sha256 = head_sha AND created_by IS NULL AND quality = 'looks'
  AND output_storage_key IS NULL AND thumbnail_storage_key IS NULL AND audit_json IS NULL
  AND NOT EXISTS (SELECT 1 FROM usage_events WHERE render_job_id = render_jobs.id);
