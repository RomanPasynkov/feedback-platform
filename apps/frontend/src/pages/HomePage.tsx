import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";
import { postPath } from "../routing";
import type { Post, Project } from "../types";

interface HomePageProps {
  posts: Post[];
  projects: Project[];
  loading: boolean;
  failed: boolean;
  authLoading: boolean;
  onCreateProject: () => void;
}

function featuredPosts(posts: Post[]): Post[] {
  // The feed arrives newest first. Prefer different projects when possible.
  const projectIds = new Set<string>();
  const selected = new Set<string>();
  for (const post of posts) {
    if (selected.size === 3) break;
    if (projectIds.has(post.projectId)) continue;
    projectIds.add(post.projectId);
    selected.add(post.id);
  }
  for (const post of posts) {
    if (selected.size === 3) break;
    selected.add(post.id);
  }
  return posts.filter((post) => selected.has(post.id));
}

export function HomePage({ posts, projects, loading, failed, authLoading, onCreateProject }: HomePageProps) {
  const discussions = featuredPosts(posts);
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));

  return <div className="home-page">
    <section className="home-hero" aria-labelledby="home-title">
      <div className="home-hero-content">
        <h1 id="home-title">Предлагайте идеи и обсуждайте, что улучшить</h1>
        <p>Откройте проект, чтобы предложить улучшение, сообщить об ошибке или поддержать чужую идею.</p>
        <div className="home-actions">
          <Link className="primary-button" to="/projects">Найти проект</Link>
          <button className="secondary-button" type="button" disabled={authLoading} onClick={onCreateProject}>
            <Icon name="plus" size={20} />Создать проект
          </button>
        </div>
      </div>
      <svg className="home-hero-art" viewBox="0 0 320 240" fill="none" stroke="currentColor" strokeWidth="5"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M219 99h34a47 47 0 0 1 47 47v12a47 47 0 0 1-37 46l4 22-38-21h-57a45 45 0 0 1-45-45v-5" />
        <path d="M70 26h96a53 53 0 0 1 53 53v23a53 53 0 0 1-53 53H95l-44 30 5-31a53 53 0 0 1-39-51V79a53 53 0 0 1 53-53Z" />
      </svg>
    </section>

    <section className="home-discussions" aria-labelledby="home-discussions-title">
      <div className="home-section-heading">
        <h2 id="home-discussions-title">Сейчас обсуждают</h2>
        <Link className="context-link" to="/feed">Открыть ленту →</Link>
      </div>
      {loading && discussions.length === 0 ? <div className="empty-state" role="status">Загружаем обсуждения…</div> :
        discussions.length > 0 ? <ul className="home-discussion-grid">
          {discussions.map((post) => <li key={post.id}>
            <Link className="home-discussion-card" to={postPath(post.projectId, post.id)}>
              <span className="home-discussion-project">{projectNames.get(post.projectId) ?? "Проект"}</span>
              <h3>{post.title}</h3>
              <span className="home-discussion-score" aria-label={`Рейтинг: ${post.score}`}>
                <Icon name={post.score < 0 ? "chevron-down" : "chevron-up"} size={16} />
                {post.score > 0 ? `+${post.score}` : post.score}
              </span>
            </Link>
          </li>)}
        </ul> : <div className="empty-state">{failed ? "Не удалось загрузить обсуждения." : "Публикаций пока нет. Откройте проект, чтобы создать первую."}</div>}
    </section>
  </div>;
}
