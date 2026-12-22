CREATE TABLE user_avatars (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  id uuid NOT NULL UNIQUE,
  image bytea NOT NULL
);

CREATE TABLE project_avatars (
  project_id uuid PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  id uuid NOT NULL UNIQUE,
  image bytea NOT NULL
);
