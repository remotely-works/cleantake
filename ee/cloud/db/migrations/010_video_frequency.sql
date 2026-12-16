ALTER TABLE repositories
  ADD COLUMN video_frequency TEXT NOT NULL DEFAULT 'pr_merge'
    CHECK (video_frequency IN ('pr_open', 'pr_merge', 'daily', 'weekly')),
  ADD COLUMN video_time_utc TEXT NOT NULL DEFAULT '00:01'
    CHECK (video_time_utc ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

UPDATE repositories SET video_frequency = 'pr_open' WHERE pr_videos_enabled;
