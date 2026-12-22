import { useMemo } from "react";
import { PostsFeed, type PostsFeedProps } from "../components/PostsFeed";
import type { Project, ProjectCatalog } from "../types";

interface ProjectPostsPageProps extends Omit<PostsFeedProps, "projectId" | "title" | "emptyMessage" | "onProjectSelect"> {
  project: Project;
  catalog: ProjectCatalog;
  onJoin: (id: string) => Promise<void>;
}

export function ProjectPostsPage({ project, catalog, onJoin, ...feedProps }: ProjectPostsPageProps) {
  const statusCounts = useMemo(() => feedProps.posts.reduce<Record<string, number>>((counts, post) => {
    if (post.status) counts[post.status] = (counts[post.status] ?? 0) + 1;
    return counts;
  }, {}), [feedProps.posts]);
  const popularTags = useMemo(() => {
    const counts = new Map<string, number>();
    feedProps.posts.forEach((post) => post.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([tag]) => tag);
  }, [feedProps.posts]);

  return <div className="content-grid">
    <PostsFeed {...feedProps} projectId={project.id} title="Предложения сообщества" emptyMessage="Публикаций пока нет. Создайте первую публикацию." />
    <aside className="project-rail">
      <section className="rail-card"><div className="rail-title"><h2>Состояние проекта</h2><span>{feedProps.posts.length}</span></div>
        {catalog.statuses.map((item) => <StatusProgress key={item.key} label={item.name} value={statusCounts[item.key] ?? 0} total={feedProps.posts.length} color={item.color} />)}
        {!catalog.statuses.length && <p className="panel-muted">Статусы пока не настроены</p>}
      </section>
      <section className="rail-card"><h2>Популярные теги</h2><div className="popular-tags">{popularTags.length ? popularTags.map((tag) => <span key={tag}>#{catalog.tags.find((item) => item.key === tag)?.name ?? tag}</span>) : <span>Тегов пока нет</span>}</div></section>
      <section className="rail-card"><h2>Участие</h2><p className="rail-copy">{project.memberCount} участников</p>
        {project.isOwner ? <span className="subtle-badge">Вы владелец проекта</span> : project.isMember ? <span className="subtle-badge">Вы участник проекта</span> : <button className="secondary-button rail-action" onClick={() => void onJoin(project.id)} type="button">Присоединиться</button>}
      </section>
    </aside>
  </div>;
}

function StatusProgress({ label, total, value, color }: { label: string; total: number; value: number; color: string }) {
  const width = total === 0 ? 0 : Math.max(8, Math.round((value / total) * 100));
  return <div className="status-progress"><div><span>{label}</span><strong>{value}</strong></div><div className="progress-track"><i style={{ width: `${width}%`, backgroundColor: color }} /></div></div>;
}
