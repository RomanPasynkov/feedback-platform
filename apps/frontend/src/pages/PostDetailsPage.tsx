import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CommentsSection } from "../components/CommentsSection";
import { pagePath } from "../routing";
import type { Post } from "../types";

interface PostDetailsPageProps {
  projectId: string;
  post?: Post;
  error?: string;
  userId?: string;
  canDeleteOthers: boolean;
  renderPost: (post: Post) => ReactNode;
  onLogin: () => void;
}

export function PostDetailsPage({ projectId, post, error, userId, canDeleteOthers, renderPost, onLogin }: PostDetailsPageProps) {
  return <div className="post-details">
    <Link className="context-link" to={pagePath("feed", projectId)}>← К обсуждениям проекта</Link>
    {error ? <p className="empty-state" role="alert">{error}</p> : !post ? <p className="empty-state" role="status">Загружаем публикацию…</p> : <>
      {renderPost(post)}
      <CommentsSection key={`${post.id}:${userId ?? "guest"}`} postId={post.id} userId={userId}
        canDeleteOthers={canDeleteOthers} onLogin={onLogin} />
    </>}
  </div>;
}
