-- Normalize the earlier manually entered positions while preserving their visible order.
WITH ranked AS (
  SELECT id, row_number() OVER (
    PARTITION BY project_id ORDER BY position ASC, created_at DESC, id DESC
  )::integer AS ordinal
  FROM project_roles
)
UPDATE project_roles AS role SET position = ranked.ordinal
FROM ranked WHERE role.id = ranked.id;

ALTER TABLE project_roles
  ADD CONSTRAINT project_roles_position_positive CHECK (position >= 1);
