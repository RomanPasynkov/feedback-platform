import { Avatar } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { LoginPrompt } from "../components/LoginPrompt";
import type { Project, User } from "../types";

export interface ProjectsPageProps {
  projects: Project[];
  loaded: boolean;
  user: User | null;
  onCreate: () => void;
  onLogin: () => void;
  onSelect: (id: string) => void;
  onJoin: (id: string) => Promise<void>;
}

export function ProjectsPage({ projects, loaded, user, onCreate, onLogin, onSelect, onJoin, onlyMine = false }: ProjectsPageProps & { onlyMine?: boolean }) {
  const visibleProjects = projects.filter((item) => !onlyMine || item.isMember);
  return <>
    <section className="page-heading"><div><p className="eyebrow">Проекты платформы</p><h1>{onlyMine ? "Мои проекты" : "Проекты"}</h1><p>{onlyMine ? "Проекты, которые вы создали или к которым присоединились." : "Откройте интересующий проект или присоединитесь к нему."}</p></div>
      <button className="primary-button" onClick={onCreate} type="button"><Icon name="plus" />Создать проект</button>
    </section>
    {!user && onlyMine ? <LoginPrompt onLogin={onLogin} /> : <>
      <div className="project-cards">{visibleProjects.map((item) => <article className="project-card" key={item.id}>
        <div className="project-card-top"><Avatar className="project-card-avatar" id={item.avatarId} kind="projects" name={item.name} />
          <span className={item.isMember && !item.isOwner && item.topRole ? "subtle-badge project-role-badge" : "subtle-badge"}
            style={item.isMember && !item.isOwner && item.topRole ? { color: item.topRole.color } : undefined}
            title={item.isMember && !item.isOwner ? item.topRole?.name : undefined}>
            {item.isOwner ? "Владелец" : item.isMember ? item.topRole?.name ?? "Участник" : "Открытый"}
          </span></div>
        <h2>{item.name}</h2><p>{item.description}</p><small>{item.memberCount} участников</small>
        <div className="project-card-actions"><button className="primary-button" onClick={() => onSelect(item.id)} type="button">Открыть</button>
          {!item.isMember && <button className="secondary-button" onClick={() => void onJoin(item.id)} type="button">Присоединиться</button>}</div>
      </article>)}</div>
      {loaded && !visibleProjects.length && <div className="empty-state">{onlyMine ? "Вы пока не участвуете в проектах. Откройте каталог или создайте свой." : "Проектов пока нет. Создайте первый проект."}</div>}
    </>}
  </>;
}
