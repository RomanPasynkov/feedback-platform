CREATE TABLE project_post_moderation_settings (
  project_id uuid PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  words_enabled boolean NOT NULL DEFAULT false,
  word_rules jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (CASE WHEN jsonb_typeof(word_rules) = 'array' THEN jsonb_array_length(word_rules) <= 50 ELSE false END),
  rate_enabled boolean NOT NULL DEFAULT false,
  rate_max_posts integer NOT NULL DEFAULT 3 CHECK (rate_max_posts BETWEEN 1 AND 100),
  rate_window_minutes integer NOT NULL DEFAULT 10 CHECK (rate_window_minutes BETWEEN 1 AND 1440),
  duplicates_enabled boolean NOT NULL DEFAULT false,
  duplicate_window_hours integer NOT NULL DEFAULT 24 CHECK (duplicate_window_hours BETWEEN 1 AND 720)
);

CREATE INDEX posts_project_author_created_idx ON posts (project_id, author_id, created_at DESC)
  WHERE author_id IS NOT NULL;
