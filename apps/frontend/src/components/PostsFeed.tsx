import type { ReactNode } from "react";
import { usePostFilters } from "../hooks/usePostFilters";
import type { Post, Project, ProjectCatalog } from "../types";
import { PostFilters } from "./PostFilters";

export interface PostsFeedProps {
  posts: Post[];
  projects: Project[];
  catalogs: Record<string, ProjectCatalog>;
  loading?: boolean;
  projectId?: string;
  title?: string;
  emptyMessage: string;
  renderPost: (post: Post) => ReactNode;
  onProjectSelect?: (id: string) => void;
}

export function PostsFeed({ posts, projects, catalogs, loading = false, projectId, title, emptyMessage, renderPost, onProjectSelect }: PostsFeedProps) {
  const { filters, setFilters, visiblePosts } = usePostFilters(posts, catalogs);
  return <section className="feed" aria-label="Лента публикаций">
    <div className="feed-heading"><div>{title && <h2>{title}</h2>}<span>{loading ? "Загружаем…" : `${visiblePosts.length} из ${posts.length}`}</span></div></div>
    <PostFilters filters={filters} onChange={setFilters} posts={posts} projects={projects} catalogs={catalogs} projectId={projectId} />
    {loading ? <div className="empty-state">Загружаем публикации…</div> : visiblePosts.length ?
      <div className={`post-list${projectId ? "" : " wide-list"}`}>{visiblePosts.map((post) => <div key={post.id}>
        {onProjectSelect && <button className="context-link" onClick={() => onProjectSelect(post.projectId)} type="button">{projects.find((item) => item.id === post.projectId)?.name ?? "Проект"} →</button>}
        {renderPost(post)}
      </div>)}</div> : <div className="empty-state">{posts.length ? "Публикаций по выбранным параметрам пока нет." : emptyMessage}</div>}
  </section>;
}
