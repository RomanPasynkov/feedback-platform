# Схема базы данных Feedback

Диаграммы показывают **текущее состояние после всех миграций**. Источник истины для создания и изменения таблиц — SQL-файлы в `apps/backend/migrations/`; этот документ нужен только для чтения и **не применяется к базе**. Показаны ключевые поля и внешние ключи, но не все столбцы, индексы и ограничения. Полный список полей с типами — в [DATABASE_TABLES.md](DATABASE_TABLES.md).

## Проекты, публикации и справочники

```mermaid
erDiagram
    users {
        uuid id PK
        text email UK
        text display_name
    }
    projects {
        uuid id PK
        uuid owner_id FK
        text name
        boolean require_post_type
        boolean require_post_tag
    }
    project_members {
        uuid project_id PK, FK
        uuid user_id PK, FK
        timestamptz joined_at
    }
    posts {
        uuid id PK
        uuid project_id FK
        uuid author_id FK
        text title
        text description
        text type FK
        text status FK
    }
    project_types {
        uuid project_id PK, FK
        text key PK
        text name
        text color
    }
    project_statuses {
        uuid project_id PK, FK
        text key PK
        boolean is_initial
    }
    project_tags {
        uuid project_id PK, FK
        text key PK
        text name
    }
    post_tags {
        uuid post_id PK, FK
        uuid project_id FK
        text tag_key PK, FK
    }
    post_votes {
        uuid post_id PK, FK
        uuid user_id PK, FK
        smallint value
    }
    notifications {
        uuid id PK
        uuid user_id FK
        uuid project_id FK
        text text
        timestamptz read_at
    }

    users |o--o{ projects : owns
    users ||--o{ project_members : joins
    projects ||--o{ project_members : has
    users |o--o{ posts : authors
    projects ||--o{ posts : contains
    projects ||--o{ project_types : defines
    projects ||--o{ project_statuses : defines
    projects ||--o{ project_tags : defines
    project_types |o--o{ posts : classifies
    project_statuses |o--o{ posts : marks
    posts ||--o{ post_tags : has
    project_tags ||--o{ post_tags : selected_in
    posts ||--o{ post_votes : receives
    users ||--o{ post_votes : casts
    users ||--o{ notifications : receives
    projects |o--o{ notifications : concerns
```

`posts.type` и `posts.status` могут быть `NULL`: тип и статус не обязательны, если настройки проекта не требуют иного. При удалении автора `posts.author_id` становится `NULL`; удалить аккаунт владельца проекта внешний ключ запрещает. `projects.owner_id` технически допускает `NULL`, но приложение создаёт проект с владельцем. `post_tags` и `post_votes` — таблицы связей, а не массивы внутри публикации. Пара `(post_id, user_id)` в `post_votes` — первичный ключ: у пользователя не бывает двух голосов за один пост. Пары `(project_id, key)` — составные ключи справочников; они не позволяют сослаться на тип, статус или тег чужого проекта.

## Роли и права

```mermaid
erDiagram
    projects {
        uuid id PK
    }
    project_members {
        uuid project_id PK, FK
        uuid user_id PK, FK
    }
    project_roles {
        uuid id PK
        uuid project_id FK
        text name
        text color
        integer position
    }
    permissions {
        text key PK
        text label
    }
    project_role_permissions {
        uuid role_id PK, FK
        text permission_key PK, FK
    }
    project_member_roles {
        uuid project_id PK, FK
        uuid user_id PK, FK
        uuid role_id PK, FK
    }

    projects ||--o{ project_roles : defines
    project_roles ||--o{ project_role_permissions : grants
    permissions ||--o{ project_role_permissions : assigned_to
    project_members ||--o{ project_member_roles : has
    project_roles ||--o{ project_member_roles : assigned_to
```

Участник хранится в `project_members` без роли по умолчанию. Роли назначаются через `project_member_roles`, права выдаются ролям через `project_role_permissions`. Владелец указан в `projects.owner_id` и получает все права без назначения роли. Составные внешние ключи не дают назначить участнику роль другого проекта.

## Вход, восстановление доступа и служебные таблицы

```mermaid
erDiagram
    users {
        uuid id PK
        text email
        text password_hash
    }
    auth_sessions {
        bytea token_hash PK
        uuid user_id FK
        timestamptz expires_at
    }
    password_reset_tokens {
        bytea token_hash PK
        uuid user_id FK
        timestamptz expires_at
        timestamptz used_at
    }
    auth_rate_limits {
        text key PK
        integer attempts
        timestamptz blocked_until
    }
    schema_migrations {
        text name PK
        timestamptz applied_at
    }

    users ||--o{ auth_sessions : has
    users ||--o{ password_reset_tokens : requests
```

`auth_rate_limits` хранит счётчики попыток входа и регистрации, а `schema_migrations` — имена уже применённых SQL-миграций. У этих двух таблиц нет внешних ключей. `schema_migrations` создаётся кодом `Database`, а остальные таблицы — миграциями.
