import { Link, useSearchParams } from "react-router-dom";
import { ProjectCatalogEditor } from "../components/ProjectCatalogEditor";
import { ProjectEditor } from "../components/ProjectEditor";
import { ProjectModerationSettings } from "../components/ProjectModerationSettings";
import type { CatalogItemInput, CatalogKind, PermissionKey, Project, ProjectCatalog, ProjectInput } from "../types";

interface ProjectSettingsPageProps {
  project: Project;
  catalog: ProjectCatalog;
  permissions: PermissionKey[];
  busy: boolean;
  onSaveProject: (input: ProjectInput) => Promise<void>;
  onAvatarChange: (id: string, file: File | null) => Promise<void>;
  onJoin: (id: string) => Promise<void>;
  onSaveRequirements: (requireType: boolean, requireTag: boolean) => Promise<void>;
  onCreateItem: (kind: CatalogKind, input: CatalogItemInput) => Promise<void>;
  onUpdateItem: (kind: CatalogKind, key: string, input: CatalogItemInput) => Promise<void>;
  onDeleteItem: (kind: CatalogKind, key: string) => Promise<void>;
}

export function ProjectSettingsPage({ project, catalog, permissions, busy, onSaveProject, onAvatarChange, onJoin, onSaveRequirements, onCreateItem, onUpdateItem, onDeleteItem }: ProjectSettingsPageProps) {
  const [params] = useSearchParams();
  const canManage = project.isOwner || permissions.includes("project.manage");
  const showModeration = canManage && params.get("tab") === "moderation";
  return <>
    <section className="page-heading"><div><p className="eyebrow">Управление проектом</p><h1>Настройки проекта</h1></div></section>
    {canManage && <nav className="settings-tabs" aria-label="Настройки проекта">
      <Link to="." aria-current={!showModeration ? "page" : undefined}>Основное</Link>
      <Link to="?tab=moderation" aria-current={showModeration ? "page" : undefined}>Модерация</Link>
    </nav>}
    {showModeration ? <ProjectModerationSettings projectId={project.id} /> :
    <div className="project-column project-wide-column">
      <div className="simple-panel settings-panel">{canManage ?
        <ProjectEditor key={project.id} initial={project} busy={busy} submitLabel="Сохранить изменения" onSubmit={onSaveProject}
          avatar={{ id: project.avatarId, onChange: (file) => onAvatarChange(project.id, file) }} /> :
        <><h2>{project.name}</h2><p className="panel-muted">{project.description}</p><p className="panel-muted">У вас нет права изменять название и описание проекта.</p>
          {!project.isMember && <button className="secondary-button" onClick={() => void onJoin(project.id)} type="button">Присоединиться</button>}</>}
      </div>
      <ProjectCatalogEditor catalog={catalog} canManage={permissions.includes("project.catalog.manage")}
        requirePostType={project.requirePostType} requirePostTag={project.requirePostTag} onSaveRequirements={onSaveRequirements}
        onCreate={onCreateItem} onUpdate={onUpdateItem} onDelete={onDeleteItem} />
    </div>}
  </>;
}
