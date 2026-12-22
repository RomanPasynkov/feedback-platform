import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import type { Post, ProjectCatalog } from "../types";
import { AppSelect } from "./AppSelect";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";
import { VoteControls } from "./VoteControls";

interface PostCardProps {
  post: Post;
  catalog?: ProjectCatalog;
  canChangeStatus: boolean;
  canClassify: boolean;
  canEdit: boolean;
  canDelete: boolean;
  busy: boolean;
  discussionPath?: string;
  children?: ReactNode;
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
  discussionPath,
  children,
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
      <VoteControls score={post.score} currentVote={post.currentUserVote} busy={busy} onVote={(value) => void onVote(post, value)} />

      <div className="post-content">
        <div className="post-meta">
          {post.type && <span className="type-badge" style={{ color: type?.color }}>{type?.name ?? post.type}</span>}
          <span className="post-byline">
            {post.authorId && authorLabel && <Avatar className="byline-avatar" id={post.authorAvatarId} kind="users" name={authorLabel} />}
            <span>{authorLabel ? `${authorLabel} · ` : ""}{date}</span>
          </span>
        </div>
        <h3>{discussionPath ? <Link to={discussionPath}>{post.title}</Link> : post.title}</h3>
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
        {children}
      </div>
    </article>
  );
}
