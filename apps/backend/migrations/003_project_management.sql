-- Permissions are global capabilities; roles and their assignments belong to a project.
CREATE TABLE permissions (
  key text PRIMARY KEY,
  label text NOT NULL
);

INSERT INTO permissions(key, label) VALUES
  ('project.manage', 'Изменять название и описание проекта'),
  ('project.roles.manage', 'Создавать и назначать роли'),
  ('project.catalog.manage', 'Управлять типами, статусами и тегами'),
  ('project.posts.manage', 'Управлять статусом и классификацией публикаций, удалять их');

CREATE TABLE project_roles (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name varchar(60) NOT NULL,
  color varchar(7) NOT NULL DEFAULT '#9B87FF' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, id),
  UNIQUE (project_id, name)
);

CREATE TABLE project_role_permissions (
  role_id uuid NOT NULL REFERENCES project_roles(id) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_key)
);

CREATE TABLE project_member_roles (
  project_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role_id uuid NOT NULL,
  PRIMARY KEY (project_id, user_id, role_id),
  FOREIGN KEY (project_id, user_id) REFERENCES project_members(project_id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (project_id, role_id) REFERENCES project_roles(project_id, id) ON DELETE CASCADE
);

CREATE TABLE project_types (
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  key varchar(64) NOT NULL,
  name varchar(60) NOT NULL,
  color varchar(7) NOT NULL DEFAULT '#9B87FF' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (project_id, key),
  UNIQUE (project_id, name)
);

CREATE TABLE project_statuses (
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  key varchar(64) NOT NULL,
  name varchar(60) NOT NULL,
  color varchar(7) NOT NULL DEFAULT '#9B87FF' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  position integer NOT NULL DEFAULT 0,
  is_initial boolean NOT NULL DEFAULT false,
  PRIMARY KEY (project_id, key),
  UNIQUE (project_id, name)
);

CREATE UNIQUE INDEX project_statuses_one_initial_idx ON project_statuses(project_id) WHERE is_initial;

CREATE TABLE project_tags (
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  key varchar(64) NOT NULL,
  name varchar(60) NOT NULL,
  color varchar(7) NOT NULL DEFAULT '#9B87FF' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (project_id, key),
  UNIQUE (project_id, name)
);

-- Turn the values already present in old posts into project-local catalog entries.
INSERT INTO project_types(project_id, key, name, color)
SELECT DISTINCT project_id, type,
  CASE type WHEN 'idea' THEN 'Идея' WHEN 'bug' THEN 'Ошибка'
    WHEN 'suggestion' THEN 'Предложение' WHEN 'complaint' THEN 'Жалоба' ELSE type END,
  CASE type WHEN 'bug' THEN '#FF96A4' WHEN 'suggestion' THEN '#81B7FF'
    WHEN 'complaint' THEN '#EFBD77' ELSE '#B6A8FF' END
FROM posts;

WITH distinct_statuses AS (
  SELECT DISTINCT project_id, status FROM posts
), ordered_statuses AS (
  SELECT project_id, status,
    row_number() OVER (PARTITION BY project_id ORDER BY CASE WHEN status = 'new' THEN 0 ELSE 1 END, status) AS ordinal
  FROM distinct_statuses
)
INSERT INTO project_statuses(project_id, key, name, color, position, is_initial)
SELECT project_id, status,
  CASE status WHEN 'new' THEN 'Новое' WHEN 'in_progress' THEN 'В работе'
    WHEN 'planned' THEN 'Запланировано' WHEN 'implemented' THEN 'Реализовано'
    WHEN 'rejected' THEN 'Отклонено' ELSE status END,
  CASE status WHEN 'in_progress' THEN '#E9B46B' WHEN 'planned' THEN '#81B7FF'
    WHEN 'implemented' THEN '#78D3A5' WHEN 'rejected' THEN '#F47B8C' ELSE '#A6AABD' END,
  ordinal, ordinal = 1
FROM ordered_statuses;

INSERT INTO project_tags(project_id, key, name)
SELECT DISTINCT p.project_id, tag, tag
FROM posts p CROSS JOIN LATERAL unnest(p.tags) AS tag;

ALTER TABLE posts ALTER COLUMN type TYPE varchar(64);
ALTER TABLE posts ALTER COLUMN status TYPE varchar(64);
ALTER TABLE posts ADD CONSTRAINT posts_type_project_fk
  FOREIGN KEY (project_id, type) REFERENCES project_types(project_id, key) ON DELETE RESTRICT;
ALTER TABLE posts ADD CONSTRAINT posts_status_project_fk
  FOREIGN KEY (project_id, status) REFERENCES project_statuses(project_id, key) ON DELETE RESTRICT;
ALTER TABLE posts ADD CONSTRAINT posts_id_project_unique UNIQUE (id, project_id);

CREATE TABLE post_tags (
  post_id uuid NOT NULL,
  project_id uuid NOT NULL,
  tag_key varchar(64) NOT NULL,
  PRIMARY KEY (post_id, tag_key),
  FOREIGN KEY (post_id, project_id) REFERENCES posts(id, project_id) ON DELETE CASCADE,
  FOREIGN KEY (project_id, tag_key) REFERENCES project_tags(project_id, key) ON DELETE RESTRICT
);

INSERT INTO post_tags(post_id, project_id, tag_key)
SELECT p.id, p.project_id, tag
FROM posts p CROSS JOIN LATERAL unnest(p.tags) AS tag;

ALTER TABLE posts DROP COLUMN tags;
