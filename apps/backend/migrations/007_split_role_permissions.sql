-- Preserve existing role capabilities while replacing broad permissions with narrower ones.
UPDATE permissions SET label='Создавать, изменять и упорядочивать роли' WHERE key='project.roles.manage';

INSERT INTO permissions(key, label) VALUES
  ('project.roles.assign', 'Назначать роли участникам'),
  ('project.posts.status.manage', 'Менять статус публикаций'),
  ('project.posts.classification.manage', 'Менять тип и теги публикаций'),
  ('project.posts.delete', 'Удалять чужие публикации');

INSERT INTO project_role_permissions(role_id, permission_key)
SELECT role_id, 'project.roles.assign' FROM project_role_permissions
WHERE permission_key='project.roles.manage'
ON CONFLICT DO NOTHING;

INSERT INTO project_role_permissions(role_id, permission_key)
SELECT old.role_id, new_permission.key
FROM project_role_permissions old
CROSS JOIN (VALUES
  ('project.posts.status.manage'),
  ('project.posts.classification.manage'),
  ('project.posts.delete')
) AS new_permission(key)
WHERE old.permission_key='project.posts.manage'
ON CONFLICT DO NOTHING;

DELETE FROM project_role_permissions WHERE permission_key='project.posts.manage';
DELETE FROM permissions WHERE key='project.posts.manage';
