import type { Post, ProjectCatalog } from "../types";
import { AppSelect } from "./AppSelect";
import { Icon } from "./Icon";

interface PostCardProps {
  post: Post;
  catalog?: ProjectCatalog;
  canChangeStatus: boolean;
  canClassify: boolean;
  canEdit: boolean;
  canDelete: boolean;
  busy: boolean;
  onVote: (post: Post, value: -1 | 1) => Promise<void>;
  onStatusChange: (postId: string, status: string | null) => Promise<void>;
  onEdit: (post: Post) => void;
  onClassification: (post: Post) => void;
  onDelete: (post: Post) => Promise<void>;
}

export function PostCard({
  post,
  catalog,
  canChangeStatus,
  canClassify,
  canEdit,
  canDelete,
  busy,
  onVote,
  onStatusChange,
  onEdit,
  onClassification,
  onDelete,
}: PostCardProps) {
  const type = catalog?.types.find((item) => item.key === post.type);
  const status = catalog?.statuses.find((item) => item.key === post.status);
  const date = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
  }).format(new Date(post.createdAt));
  const authorLabel = post.authorName?.trim() || (post.authorId === null ? "Автор удалён" : null);

  return (
    <article className="post-card">
      <div className="vote-panel" aria-label={`Рейтинг: ${post.score}`} data-vote={post.currentUserVote}>
        <button
          aria-label="Поддержать"
          aria-pressed={post.currentUserVote === 1}
          className={post.currentUserVote === 1 ? "vote-button active" : "vote-button"}
          disabled={busy}
          onClick={() => onVote(post, 1)}
          type="button"
        >
          <Icon name="chevron-up" size={18} />
        </button>
        <strong>{post.score}</strong>
        <button
          aria-label="Не поддерживать"
          aria-pressed={post.currentUserVote === -1}
          className={post.currentUserVote === -1 ? "vote-button active" : "vote-button"}
          disabled={busy}
          onClick={() => onVote(post, -1)}
          type="button"
        >
          <Icon name="chevron-down" size={18} />
        </button>
      </div>

      <div className="post-content">
        <div className="post-meta">
          {post.type && <span className="type-badge" style={{ color: type?.color }}>{type?.name ?? post.type}</span>}
          <span className="post-byline">{authorLabel ? `${authorLabel} · ` : ""}{date}</span>
        </div>
        <h3>{post.title}</h3>
        <p>{post.description}</p>

        <div className="post-footer">
          <div className="tags" aria-label="Теги">
            {post.tags.map((tag) => <span key={tag}><Icon name="hash" size={11} />{catalog?.tags.find((item) => item.key === tag)?.name ?? tag}</span>)}
          </div>

          {canChangeStatus && catalog?.statuses.length ? (
            <div className="status-control">
              <AppSelect ariaLabel="Статус публикации" disabled={busy} value={post.status ?? ""}
                onChange={(value) => void onStatusChange(post.id, value || null)}
                options={[{ value: "", label: "Без статуса" },
                  ...catalog.statuses.map((item) => ({ value: item.key, label: item.name }))]} />
            </div>
          ) : post.status ? (
            <span className="status-badge" style={{ color: status?.color }}>
              <i aria-hidden="true" />
              {status?.name ?? post.status}
            </span>
          ) : null}
        </div>
        {(canEdit || canClassify || canDelete) && <div className="post-actions">
          {canEdit && <button disabled={busy} onClick={() => onEdit(post)} type="button">Изменить текст</button>}
          {canClassify && <button disabled={busy} onClick={() => onClassification(post)} type="button">Тип и теги</button>}
          {canDelete && <button className="danger-link" disabled={busy} onClick={() => void onDelete(post)} type="button">Удалить</button>}
        </div>}
      </div>
    </article>
  );
}
