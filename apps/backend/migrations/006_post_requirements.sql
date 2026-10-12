ALTER TABLE projects
  ADD COLUMN require_post_type boolean NOT NULL DEFAULT false,
  ADD COLUMN require_post_tag boolean NOT NULL DEFAULT false;
