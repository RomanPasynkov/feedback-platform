import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { matchPath, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  changePostStatus, createCatalogItem, createPost, createProject, createProjectRole,
  deleteCatalogItem, deletePost, deleteProjectRole, getAllPosts, getCurrentUser, getMyPosts,
  getNotifications, getPosts, getProjectCatalog, getProjectMembers, getProjectPermissions,
  getProjectRoles, getProjects, joinProject, logout, markNotificationRead, reorderProjectRoles,
  setMemberRoles, updateCatalogItem, updatePostClassification, updatePostContent,
  updatePostRequirements,
  updateProject, updateProjectRole, voteForPost,
} from "./api";
import { AuthForm } from "./components/AuthForm";
import { AppSelect } from "./components/AppSelect";
import { CreatePostForm } from "./components/CreatePostForm";
import { EditPostForm } from "./components/EditPostForm";
import { Icon } from "./components/Icon";
import { MemberRolePicker } from "./components/MemberRolePicker";
import { PostCard } from "./components/PostCard";
import { ProfileMenu } from "./components/ProfileMenu";
import { ProfileSettings } from "./components/ProfileSettings";
import { ProjectCatalogEditor } from "./components/ProjectCatalogEditor";
import { ProjectRolesEditor } from "./components/ProjectRolesEditor";
import type { CatalogItemInput, CatalogKind, CreatePostInput, Notification, PermissionKey, Post, Project, ProjectCatalog, ProjectInput, ProjectMember, ProjectRole, RoleInput, User } from "./types";

const EMPTY_CATALOG: ProjectCatalog = { types: [], statuses: [], tags: [] };
type Page = "home" | "global-feed" | "feed" | "catalog" | "my-projects" | "members" | "settings" | "my-posts" | "notifications" | "profile-settings";
const pageTitles: Record<Page, string> = {
  home: "Главная", "global-feed": "Лента", feed: "Обсуждения", catalog: "Проекты", "my-projects": "Мои проекты",
  members: "Участники", settings: "Настройки проекта", "my-posts": "Мои публикации",
  notifications: "Уведомления", "profile-settings": "Настройки профиля",
};

function pagePath(page: Page, projectId: string): string {
  if (!projectId && (page === "feed" || page === "members" || page === "settings")) return "/projects";
  switch (page) {
    case "home": return "/";
    case "global-feed": return "/feed";
    case "catalog": return "/projects";
    case "my-projects": return "/my/projects";
    case "feed": return `/projects/${projectId}/posts`;
    case "members": return `/projects/${projectId}/members`;
    case "settings": return `/projects/${projectId}/settings`;
    case "my-posts": return "/my/posts";
    case "notifications": return "/notifications";
    case "profile-settings": return "/profile/settings";
  }
}

function pageFromPath(pathname: string): Page {
  if (pathname === "/") return "home";
  if (pathname === "/feed") return "global-feed";
  if (pathname === "/projects") return "catalog";
  if (pathname === "/my/projects") return "my-projects";
  if (pathname === "/my/posts") return "my-posts";
  if (pathname === "/notifications") return "notifications";
  if (pathname === "/profile/settings") return "profile-settings";
  const match = matchPath("/projects/:projectId/:section", pathname);
  if (match?.params.section === "members") return "members";
  if (match?.params.section === "settings") return "settings";
  return "feed";
}

export function App() {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const page = pageFromPath(location.pathname);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(() => localStorage.getItem("feedback.projectId") ?? "");
  const routeProjectId = matchPath("/projects/:projectId/:section", location.pathname)?.params.projectId;
  const projectId = routeProjectId ?? selectedProjectId;
  const [posts, setPosts] = useState<Post[]>([]);
  const [globalPosts, setGlobalPosts] = useState<Post[]>([]);
  const [globalPostsLoading, setGlobalPostsLoading] = useState(false);
  const [myPosts, setMyPosts] = useState<Post[]>([]);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [roles, setRoles] = useState<ProjectRole[]>([]);
  const [permissions, setPermissions] = useState<PermissionKey[]>([]);
  const [permissionsByProject, setPermissionsByProject] = useState<Record<string, PermissionKey[]>>({});
  const [catalogs, setCatalogs] = useState<Record<string, ProjectCatalog>>({});
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyPostId, setBusyPostId] = useState<string>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(() => new URLSearchParams(window.location.search).has("reset"));
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [editPost, setEditPost] = useState<{ post: Post; mode: "content" | "classification" } | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const project = projects.find((candidate) => candidate.id === routeProjectId);
  const catalog = project ? catalogs[project.id] ?? EMPTY_CATALOG : EMPTY_CATALOG;
  const ownRoleIds = members.find((member) => member.id === user?.id)?.roleIds ?? [];
  const maxRolePosition = project?.isOwner ? Infinity : Math.max(-1, ...roles
    .filter((role) => ownRoleIds.includes(role.id) && role.permissions.includes("project.roles.manage"))
    .map((role) => role.position));
  const maxAssignPosition = project?.isOwner ? Infinity : Math.max(-1, ...roles
    .filter((role) => ownRoleIds.includes(role.id))
    .map((role) => role.position));

  useEffect(() => {
    if (routeProjectId && projects.some((item) => item.id === routeProjectId)) setSelectedProjectId(routeProjectId);
  }, [routeProjectId, projects]);

  useEffect(() => {
    if (selectedProjectId) localStorage.setItem("feedback.projectId", selectedProjectId);
    else localStorage.removeItem("feedback.projectId");
  }, [selectedProjectId]);

  useEffect(() => {
    setError(undefined);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    getCurrentUser().then(setUser).catch(showError).finally(() => setAuthLoading(false));
  }, []);

  useEffect(() => {
    setPermissionsByProject({});
    getProjects().then((items) => {
      setProjects(items);
      setSelectedProjectId((current) => items.some((item) => item.id === current) ? current : items[0]?.id ?? "");
      void Promise.all(items.map(async (item) => [item.id, await getProjectCatalog(item.id)] as const))
        .then((entries) => setCatalogs(Object.fromEntries(entries))).catch(showError);
      void Promise.all(items.map(async (item) => [item.id, await getProjectPermissions(item.id)] as const))
        .then((entries) => setPermissionsByProject(Object.fromEntries(entries))).catch(showError);
    }).catch(showError).finally(() => setProjectsLoaded(true));
  }, [user]);

  useEffect(() => {
    if (!project) { setPosts([]); setLoading(false); return; }
    let current = true;
    setPosts([]);
    setLoading(true);
    getPosts(project.id).then((items) => { if (current) { setPosts(items); setError(undefined); } })
      .catch((reason) => { if (current) showError(reason); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [project?.id, user]);

  useEffect(() => {
    let current = true;
    setPermissions([]);
    setRoles([]);
    setMembers([]);
    if (project) {
      getProjectPermissions(project.id).then((value) => { if (current) {
        setPermissions(value);
        setPermissionsByProject((all) => ({ ...all, [project.id]: value }));
      } }).catch((reason) => { if (current) showError(reason); });
      getProjectRoles(project.id).then((value) => { if (current) setRoles(value); }).catch((reason) => { if (current) showError(reason); });
      getProjectMembers(project.id).then((value) => { if (current) setMembers(value); }).catch((reason) => { if (current) showError(reason); });
    }
    return () => { current = false; };
  }, [project?.id, user, projects.length]);

  useEffect(() => {
    setQuery("");
    setStatus("all");
  }, [projectId]);

  useEffect(() => {
    if (page === "members" && project) getProjectMembers(project.id).then(setMembers).catch(showError);
    if (page === "my-posts" && user) getMyPosts().then(setMyPosts).catch(showError);
    if (page === "notifications" && user) getNotifications().then(setNotifications).catch(showError);
  }, [page, project?.id, user]);

  useEffect(() => {
    if (page !== "global-feed") return;
    let current = true;
    setGlobalPostsLoading(true);
    getAllPosts().then((items) => { if (current) setGlobalPosts(items); })
      .catch((reason) => { if (current) showError(reason); })
      .finally(() => { if (current) setGlobalPostsLoading(false); });
    return () => { current = false; };
  }, [page, user]);

  const visiblePosts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return posts.filter((post) =>
      (status === "all" || (status === "without-status" ? post.status === null : post.status === status)) &&
      `${post.title} ${post.description} ${post.tags.join(" ")}`.toLowerCase().includes(normalized));
  }, [posts, query, status]);

  const statusCounts = useMemo(() => posts.reduce<Record<string, number>>((counts, post) => {
    if (post.status) counts[post.status] = (counts[post.status] ?? 0) + 1;
    return counts;
  }, {}), [posts]);

  const popularTags = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((post) => post.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([tag]) => tag);
  }, [posts]);

  function showError(reason: unknown): void {
    setError(reason instanceof Error ? reason.message : "Произошла неизвестная ошибка");
  }

  function showNotice(message: string): void {
    setNotice(message);
    window.setTimeout(() => setNotice(undefined), 3000);
  }

  function requireLogin(action: () => void): void {
    if (user) action(); else setAuthOpen(true);
  }

  function selectProject(id: string): void {
    setSelectedProjectId(id);
    setQuery("");
    setStatus("all");
    routerNavigate(pagePath("feed", id));
  }

  function handleAuthSuccess(nextUser: User): void {
    setUser(nextUser);
    setAuthOpen(false);
    showNotice(`Вы вошли как ${nextUser.displayName}`);
  }

  async function handleLogout(): Promise<void> {
    try {
      await logout();
      setUser(null);
      setFormOpen(false);
      setMyPosts([]);
      setGlobalPosts([]);
      setNotifications([]);
      showNotice("Вы вышли из аккаунта");
    } catch (reason) { showError(reason); }
  }

  async function handleCreate(input: CreatePostInput): Promise<void> {
    if (!project) return;
    setBusy(true);
    setError(undefined);
    try {
      const post = await createPost(input, project.id);
      setPosts((current) => [post, ...current]);
      setGlobalPosts((current) => [post, ...current]);
      setFormOpen(false);
      setProjects(await getProjects());
      showNotice("Публикация создана");
    } catch (reason) { showError(reason); throw reason; }
    finally { setBusy(false); }
  }

  async function handleVote(post: Post, value: -1 | 1): Promise<void> {
    if (!user) { setAuthOpen(true); return; }
    setBusyPostId(post.id);
    try {
      replacePost(await voteForPost(post.id, post.currentUserVote === value ? 0 : value));
    } catch (reason) { showError(reason); }
    finally { setBusyPostId(undefined); }
  }

  async function handleStatusChange(id: string, nextStatus: string | null): Promise<void> {
    setBusyPostId(id);
    try {
      const updated = await changePostStatus(id, nextStatus);
      replacePost(updated);
      showNotice(`Статус изменён: ${nextStatus ? (catalogs[updated.projectId]?.statuses.find((item) => item.key === nextStatus)?.name ?? nextStatus) : "без статуса"}`);
    } catch (reason) { showError(reason); }
    finally { setBusyPostId(undefined); }
  }

  async function handleEditContent(title: string, description: string): Promise<void> {
    if (!editPost) return;
    setBusy(true);
    try { replacePost(await updatePostContent(editPost.post.id, title, description)); setEditPost(null); showNotice("Текст обновлён"); }
    catch (reason) { showError(reason); throw reason; }
    finally { setBusy(false); }
  }

  async function handleEditClassification(type: string | null, tags: string[]): Promise<void> {
    if (!editPost) return;
    setBusy(true);
    try { replacePost(await updatePostClassification(editPost.post.id, type, tags)); setEditPost(null); showNotice("Тип и теги обновлены"); }
    catch (reason) { showError(reason); throw reason; }
    finally { setBusy(false); }
  }

  async function handleDeletePost(post: Post): Promise<void> {
    if (!window.confirm(`Безвозвратно удалить публикацию «${post.title}»?`)) return;
    setBusyPostId(post.id);
    try {
      await deletePost(post.id);
      setPosts((current) => current.filter((item) => item.id !== post.id));
      setMyPosts((current) => current.filter((item) => item.id !== post.id));
      setGlobalPosts((current) => current.filter((item) => item.id !== post.id));
      showNotice("Публикация удалена");
    } catch (reason) { showError(reason); }
    finally { setBusyPostId(undefined); }
  }

  function replacePost(updated: Post): void {
    setPosts((current) => current.map((post) => post.id === updated.id ? updated : post));
    setMyPosts((current) => current.map((post) => post.id === updated.id ? updated : post));
    setGlobalPosts((current) => current.map((post) => post.id === updated.id ? updated : post));
  }

  async function handleCreateProject(input: ProjectInput): Promise<void> {
    setBusy(true);
    try {
      const created = await createProject(input);
      setProjects((current) => [created, ...current]);
      setCatalogs((current) => ({ ...current, [created.id]: EMPTY_CATALOG }));
      setProjectFormOpen(false);
      selectProject(created.id);
      showNotice("Проект создан");
    } catch (reason) { showError(reason); }
    finally { setBusy(false); }
  }

  async function handleJoin(id: string): Promise<void> {
    if (!user) { setAuthOpen(true); return; }
    try {
      const joined = await joinProject(id);
      setProjects((current) => current.map((item) => item.id === id ? joined : item));
      if (projectId === id) setMembers(await getProjectMembers(id));
      showNotice("Вы присоединились к проекту");
    } catch (reason) { showError(reason); }
  }

  async function handleSaveProject(input: ProjectInput): Promise<void> {
    if (!project) return;
    setBusy(true);
    try {
      const updated = await updateProject(project.id, input);
      setProjects((current) => current.map((item) => item.id === updated.id ? updated : item));
      showNotice("Настройки проекта сохранены");
    } catch (reason) { showError(reason); }
    finally { setBusy(false); }
  }

  async function handleSavePostRequirements(requireType: boolean, requireTag: boolean): Promise<void> {
    if (!project) return;
    try {
      const updated = await updatePostRequirements(project.id, requireType, requireTag);
      setProjects((current) => current.map((item) => item.id === project.id ? { ...item, ...updated } : item));
      showNotice("Правила публикации сохранены");
    } catch (reason) { showError(reason); throw reason; }
  }

  async function refreshCatalog(): Promise<void> {
    if (!project) return;
    const updated = await getProjectCatalog(project.id);
    setCatalogs((current) => ({ ...current, [project.id]: updated }));
  }

  async function handleCatalogCreate(kind: CatalogKind, input: CatalogItemInput): Promise<void> {
    if (!project) return;
    try { await createCatalogItem(project.id, kind, input); await refreshCatalog(); showNotice("Добавлено в справочник"); }
    catch (reason) { showError(reason); throw reason; }
  }

  async function handleCatalogUpdate(kind: CatalogKind, key: string, input: CatalogItemInput): Promise<void> {
    if (!project) return;
    try { await updateCatalogItem(project.id, kind, key, input); await refreshCatalog(); showNotice("Справочник обновлён"); }
    catch (reason) { showError(reason); throw reason; }
  }

  async function handleCatalogDelete(kind: CatalogKind, key: string): Promise<void> {
    if (!project) return;
    try { await deleteCatalogItem(project.id, kind, key); await refreshCatalog(); showNotice("Элемент удалён"); }
    catch (reason) { showError(reason); throw reason; }
  }

  async function refreshRoles(): Promise<void> {
    if (!project) return;
    const [nextRoles, nextMembers, nextPermissions, nextProjects] = await Promise.all([
      getProjectRoles(project.id), getProjectMembers(project.id), getProjectPermissions(project.id), getProjects(),
    ]);
    setRoles(nextRoles); setMembers(nextMembers); setPermissions(nextPermissions); setProjects(nextProjects);
    setPermissionsByProject((all) => ({ ...all, [project.id]: nextPermissions }));
  }

  async function handleRoleCreate(input: RoleInput): Promise<void> {
    if (!project) return;
    try { await createProjectRole(project.id, input); await refreshRoles(); showNotice("Роль создана"); }
    catch (reason) { showError(reason); throw reason; }
  }

  async function handleRoleUpdate(roleId: string, input: RoleInput): Promise<void> {
    if (!project) return;
    try { await updateProjectRole(project.id, roleId, input); await refreshRoles(); showNotice("Роль обновлена"); }
    catch (reason) { showError(reason); throw reason; }
  }

  async function handleRoleDelete(roleId: string): Promise<void> {
    if (!project) return;
    try { await deleteProjectRole(project.id, roleId); await refreshRoles(); showNotice("Роль удалена"); }
    catch (reason) { showError(reason); throw reason; }
  }

  async function handleRoleReorder(roleIds: string[]): Promise<void> {
    if (!project) return;
    try { await reorderProjectRoles(project.id, roleIds); await refreshRoles(); setError(undefined); showNotice("Порядок ролей сохранён"); }
    catch (reason) { showError(reason); throw reason; }
  }

  async function handleMemberRoles(memberId: string, roleIds: string[]): Promise<void> {
    if (!project) return;
    try { await setMemberRoles(project.id, memberId, roleIds); await refreshRoles(); showNotice("Роли участника обновлены"); }
    catch (reason) { showError(reason); throw reason; }
  }

  async function handleReadNotification(id: string): Promise<void> {
    try {
      const updated = await markNotificationRead(id);
      setNotifications((current) => current.map((item) => item.id === id ? updated : item));
    } catch (reason) { showError(reason); }
  }

  function renderPostCard(post: Post) {
    const owner = projects.find((item) => item.id === post.projectId)?.isOwner ?? false;
    const granted = post.projectId === project?.id ? permissions : (permissionsByProject[post.projectId] ?? []);
    const allows = (permission: PermissionKey) => owner || granted.includes(permission);
    return <PostCard busy={busyPostId === post.id}
      canChangeStatus={allows("project.posts.status.manage")}
      canClassify={allows("project.posts.classification.manage")}
      canEdit={post.authorId === user?.id}
      canDelete={allows("project.posts.delete") || post.authorId === user?.id}
      catalog={catalogs[post.projectId]} onStatusChange={handleStatusChange} onVote={handleVote}
      onEdit={(item) => setEditPost({ post: item, mode: "content" })}
      onClassification={(item) => setEditPost({ post: item, mode: "classification" })}
      onDelete={handleDeletePost} post={post} />;
  }

  return (
    <div className="app-shell" id="top">
      <header className="site-header">
        <div className="site-header-inner">
          <NavLink className="brand brand-button" to="/" aria-label="Feedback — на главную">
            <span className="brand-mark"><Icon name="message" size={19} /></span><span>Feedback</span>
          </NavLink>
          <nav aria-label="Основная навигация" className="site-nav">
            <NavLink end to="/">Главная</NavLink>
            <NavLink to="/projects">Проекты</NavLink>
            <NavLink to="/feed">Лента</NavLink>
          </nav>
          <div className="site-header-actions">
            {user ? <ProfileMenu user={user} onLogout={handleLogout} /> : <button className="primary-button auth-top-button" disabled={authLoading} onClick={() => setAuthOpen(true)} type="button">Войти</button>}
          </div>
        </div>
      </header>

        <main className="project-page">
          {error && <div className="message error-message" role="alert">{error}</div>}
          {routeProjectId && project && <>
            <section className="project-hero">
              <div><p className="eyebrow">Проект</p><h1>{project.name}</h1><p>{project.description}</p>
                <div className="hero-stats"><span><Icon name="users" size={16} />{project.memberCount} участников</span><span><Icon name="message" size={16} />{posts.length} публикаций</span></div>
              </div>
              <button className="primary-button create-button" onClick={() => requireLogin(() => setFormOpen(true))} type="button"><Icon name="plus" />Создать пост</button>
            </section>
            <nav aria-label="Разделы проекта" className="project-tabs">
              <NavLink to={pagePath("feed", project.id)}>Обсуждения</NavLink>
              <NavLink to={pagePath("members", project.id)}>Участники</NavLink>
              {(project.isOwner || permissions.includes("project.manage") || permissions.includes("project.catalog.manage")) && <NavLink to={pagePath("settings", project.id)}>Настройки проекта</NavLink>}
            </nav>
          </>}
          <Routes>
          <Route path="/" element={<section className="home-placeholder"><p className="eyebrow">Feedback</p><h1>Место для идей и обратной связи</h1><p>Главную страницу мы оформим позже. Пока можно открыть проекты и общую ленту публикаций.</p><div className="home-actions"><NavLink className="primary-button" to="/projects">Смотреть проекты</NavLink><NavLink className="secondary-button" to="/feed">Открыть ленту</NavLink></div></section>} />

          <Route path="/feed" element={<>
            <section className="page-heading"><div><p className="eyebrow">Сообщество</p><h1>Лента</h1><p>Публикации из всех проектов.</p></div></section>
            {globalPostsLoading ? <div className="empty-state">Загружаем публикации…</div> : globalPosts.length ? <div className="post-list wide-list">{globalPosts.map((post) => <div key={post.id}>
              <button className="context-link" onClick={() => selectProject(post.projectId)} type="button">{projects.find((item) => item.id === post.projectId)?.name ?? "Проект"} →</button>
              {renderPostCard(post)}
            </div>)}</div> : <div className="empty-state">Публикаций пока нет. Откройте проект, чтобы создать первую.</div>}
          </>} />

          <Route path="/projects/:projectId/posts" element={project ? <>
            <div className="content-grid">
              <section className="feed" aria-label="Лента публикаций">
                <div className="feed-heading"><div><h2>Предложения сообщества</h2><span>{visiblePosts.length} из {posts.length}</span></div></div>
                <div className="filters">
                  <label className="search-field"><Icon name="search" /><input onChange={(event) => setQuery(event.target.value)} placeholder="Найти предложение..." ref={searchInputRef} type="search" value={query} /></label>
                  <div className="filter-select"><Icon name="filter" size={16} />
                    <AppSelect ariaLabel="Фильтр по статусу" value={status} onChange={setStatus}
                      options={[{ value: "all", label: "Все статусы" },
                        ...(posts.some((post) => post.status === null) ? [{ value: "without-status", label: "Без статуса" }] : []),
                        ...catalog.statuses.map((item) => ({ value: item.key, label: item.name }))]} />
                  </div>
                </div>
                {loading ? <div className="empty-state">Загружаем публикации…</div> : visiblePosts.length === 0 ? <div className="empty-state">Публикаций по выбранным параметрам пока нет.</div> :
                  <div className="post-list">{visiblePosts.map((post) => <div key={post.id}>{renderPostCard(post)}</div>)}</div>}
              </section>
              <aside className="project-rail">
                <section className="rail-card"><div className="rail-title"><h2>Состояние проекта</h2><span>{posts.length}</span></div>
                  {catalog.statuses.map((item) => <StatusProgress key={item.key} label={item.name} value={statusCounts[item.key] ?? 0} total={posts.length} color={item.color} />)}
                  {!catalog.statuses.length && <p className="panel-muted">Статусы пока не настроены</p>}
                </section>
                <section className="rail-card"><h2>Популярные теги</h2><div className="popular-tags">{popularTags.length ? popularTags.map((tag) => <span key={tag}>#{catalog.tags.find((item) => item.key === tag)?.name ?? tag}</span>) : <span>Тегов пока нет</span>}</div></section>
                <section className="rail-card"><h2>Участие</h2><p className="rail-copy">{project?.memberCount ?? 0} участников</p>
                  {project?.isOwner ? <span className="subtle-badge">Вы владелец проекта</span> : project?.isMember ? <span className="subtle-badge">Вы участник проекта</span> : <button className="secondary-button rail-action" onClick={() => project && void handleJoin(project.id)} type="button">Присоединиться</button>}
                </section>
              </aside>
            </div>
          </> : <ProjectNotFound loaded={projectsLoaded} />} />

          <Route path="/projects/:projectId/about" element={project ?
            <Navigate to={pagePath("feed", project.id)} replace /> : <ProjectNotFound loaded={projectsLoaded} />} />

          {["/projects", "/my/projects"].map((path) => <Route key={path} path={path} element={<>
            <section className="page-heading"><div><p className="eyebrow">Проекты платформы</p><h1>{pageTitles[page]}</h1><p>{page === "catalog" ? "Откройте интересующий проект или присоединитесь к нему." : "Проекты, которые вы создали или к которым присоединились."}</p></div>
              <button className="primary-button" onClick={() => requireLogin(() => setProjectFormOpen(true))} type="button"><Icon name="plus" />Создать проект</button>
            </section>
            {!user && page === "my-projects" ? <LoginPrompt onLogin={() => setAuthOpen(true)} /> :
              <div className="project-cards">{projects.filter((item) => page === "catalog" || item.isMember).map((item) =>
                <article className="project-card" key={item.id}>
                  <div className="project-card-top"><span className="project-logo">{item.name.slice(0, 1).toUpperCase()}</span>
                    <span className={item.isMember && !item.isOwner && item.topRole ? "subtle-badge project-role-badge" : "subtle-badge"}
                      style={item.isMember && !item.isOwner && item.topRole ? { color: item.topRole.color } : undefined}
                      title={item.isMember && !item.isOwner ? item.topRole?.name : undefined}>
                      {item.isOwner ? "Владелец" : item.isMember ? item.topRole?.name ?? "Участник" : "Открытый"}
                    </span></div>
                  <h2>{item.name}</h2><p>{item.description}</p><small>{item.memberCount} участников</small>
                  <div className="project-card-actions"><button className="primary-button" onClick={() => selectProject(item.id)} type="button">Открыть</button>
                    {!item.isMember && <button className="secondary-button" onClick={() => void handleJoin(item.id)} type="button">Присоединиться</button>}</div>
                </article>)}</div>}
            {page === "catalog" && projectsLoaded && projects.length === 0 && <div className="empty-state">Проектов пока нет. Создайте первый проект.</div>}
            {page === "my-projects" && user && !projects.some((item) => item.isMember) && <div className="empty-state">Вы пока не участвуете в проектах. Откройте каталог или создайте свой.</div>}
          </>} />)}

          <Route path="/projects/:projectId/members" element={project ? <>
            <section className="page-heading"><div><p className="eyebrow">{project?.name}</p><h1>Участники</h1><p>При публикации поста вы автоматически становитесь участником проекта.</p></div>
              {project && !project.isMember && <button className="primary-button" onClick={() => void handleJoin(project.id)} type="button">Присоединиться</button>}
            </section>
            <div className="project-column project-wide-column">
            <div className="simple-panel wide-list"><div className="panel-heading"><h2>Сообщество</h2><span>{members.length}</span></div>
              {members.length ? members.map((member) => <div className="member-row" key={member.id}>
                <span className="avatar">{member.displayName.slice(0, 2).toUpperCase()}</span><strong>{member.displayName}{member.id === user?.id ? " · вы" : ""}</strong>
                <MemberRolePicker member={member} roles={roles} canAssign={permissions.includes("project.roles.assign")}
                  maxPosition={maxAssignPosition} onSave={handleMemberRoles} />
              </div>) : <p className="panel-muted">Участников пока нет.</p>}
            </div>
            <ProjectRolesEditor roles={roles} canManage={permissions.includes("project.roles.manage")}
              maxPosition={maxRolePosition} ownRoleIds={ownRoleIds} grantablePermissions={permissions}
              onCreate={handleRoleCreate} onUpdate={handleRoleUpdate} onDelete={handleRoleDelete}
              onReorder={handleRoleReorder} />
            </div>
          </> : <ProjectNotFound loaded={projectsLoaded} />} />

          <Route path="/projects/:projectId/settings" element={project ? <>
            <section className="page-heading"><div><p className="eyebrow">Управление проектом</p><h1>Настройки проекта</h1><p>Название и описание проекта видят все участники.</p></div></section>
            <div className="project-column project-wide-column">
            <div className="simple-panel settings-panel">{permissions.includes("project.manage") ?
              <ProjectEditor key={project.id} initial={project} busy={busy} submitLabel="Сохранить изменения" onSubmit={handleSaveProject} /> :
              <><h2>{project?.name}</h2><p className="panel-muted">{project?.description}</p><p className="panel-muted">Редактировать проект может только его владелец.</p>
                {project && !project.isMember && <button className="secondary-button" onClick={() => void handleJoin(project.id)} type="button">Присоединиться</button>}</>}
            </div>
            <ProjectCatalogEditor catalog={catalog} canManage={permissions.includes("project.catalog.manage")}
              requirePostType={project.requirePostType} requirePostTag={project.requirePostTag}
              onSaveRequirements={handleSavePostRequirements}
              onCreate={handleCatalogCreate} onUpdate={handleCatalogUpdate} onDelete={handleCatalogDelete} />
            </div>
          </> : <ProjectNotFound loaded={projectsLoaded} />} />

          <Route path="/my/posts" element={<>
            <section className="page-heading"><div><p className="eyebrow">Личное</p><h1>Мои публикации</h1><p>Все ваши публикации во всех проектах.</p></div></section>
            {!user ? <LoginPrompt onLogin={() => setAuthOpen(true)} /> : myPosts.length ? <div className="post-list wide-list">{myPosts.map((post) => <div key={post.id}>
              <button className="context-link" onClick={() => selectProject(post.projectId)} type="button">{projects.find((item) => item.id === post.projectId)?.name ?? "Проект"} →</button>
              {renderPostCard(post)}
            </div>)}</div> : <div className="empty-state">У вас пока нет публикаций. Создайте первую в любом проекте.</div>}
          </>} />

          <Route path="/notifications" element={<>
            <section className="page-heading"><div><p className="eyebrow">Личное</p><h1>Уведомления</h1><p>Здесь появятся изменения статусов ваших публикаций.</p></div></section>
            {!user ? <LoginPrompt onLogin={() => setAuthOpen(true)} /> : notifications.length ? <div className="simple-panel">{notifications.map((item) =>
              <div className={item.readAt ? "notification-row" : "notification-row unread"} key={item.id}>
                <div><strong>{item.text}</strong><small>{new Date(item.createdAt).toLocaleString("ru-RU")}</small></div>
                {item.readAt ? <span className="subtle-badge">Прочитано</span> : <button className="secondary-button" onClick={() => void handleReadNotification(item.id)} type="button">Прочитано</button>}
              </div>)}</div> : <div className="empty-state">Пока уведомлений нет.</div>}
          </>} />
          <Route path="/profile/settings" element={<>
            <section className="page-heading"><div><p className="eyebrow">Аккаунт</p><h1>Настройки профиля</h1><p>Измените имя, email или пароль.</p></div></section>
            {user ? <ProfileSettings key={user.id} user={user} onUpdated={setUser} /> : <LoginPrompt onLogin={() => setAuthOpen(true)} />}
          </>} />
          <Route path="*" element={<Navigate to="/projects" replace />} />
          </Routes>
        </main>

      {formOpen && <div className="modal-backdrop" onMouseDown={() => setFormOpen(false)} role="presentation"><div aria-labelledby="create-post-title" aria-modal="true" className="modal" onMouseDown={(event) => event.stopPropagation()} role="dialog">
        <button aria-label="Закрыть форму" className="modal-close" onClick={() => setFormOpen(false)} type="button"><Icon name="close" /></button>
        <CreatePostForm catalog={catalog} requireType={project?.requirePostType ?? false} requireTag={project?.requirePostTag ?? false}
          onCancel={() => setFormOpen(false)} submitting={busy} onSubmit={handleCreate} />
      </div></div>}

      {editPost && <div className="modal-backdrop" onMouseDown={() => setEditPost(null)} role="presentation"><div aria-labelledby="edit-post-title" aria-modal="true" className="modal" onMouseDown={(event) => event.stopPropagation()} role="dialog">
        <button aria-label="Закрыть форму" className="modal-close" onClick={() => setEditPost(null)} type="button"><Icon name="close" /></button>
        <EditPostForm key={`${editPost.post.id}:${editPost.mode}`} post={editPost.post} catalog={catalogs[editPost.post.projectId] ?? EMPTY_CATALOG}
          requireType={projects.find((item) => item.id === editPost.post.projectId)?.requirePostType ?? false}
          requireTag={projects.find((item) => item.id === editPost.post.projectId)?.requirePostTag ?? false}
          mode={editPost.mode} busy={busy} onContent={handleEditContent} onClassification={handleEditClassification}
          onCancel={() => setEditPost(null)} />
      </div></div>}

      {authOpen && <div className="modal-backdrop" onMouseDown={() => setAuthOpen(false)} role="presentation"><div aria-labelledby="auth-title" aria-modal="true" className="modal auth-modal" onMouseDown={(event) => event.stopPropagation()} role="dialog">
        <button aria-label="Закрыть форму" className="modal-close" onClick={() => setAuthOpen(false)} type="button"><Icon name="close" /></button>
        <AuthForm initialResetToken={new URLSearchParams(window.location.search).get("reset") ?? undefined}
          onCancel={() => setAuthOpen(false)} onSuccess={handleAuthSuccess} />
      </div></div>}

      {projectFormOpen && <div className="modal-backdrop" onMouseDown={() => setProjectFormOpen(false)} role="presentation"><div aria-labelledby="project-form-title" aria-modal="true" className="modal" onMouseDown={(event) => event.stopPropagation()} role="dialog">
        <button aria-label="Закрыть форму" className="modal-close" onClick={() => setProjectFormOpen(false)} type="button"><Icon name="close" /></button>
        <div className="create-form"><p className="eyebrow">Новый проект</p><h2 id="project-form-title">Создать проект</h2>
          <ProjectEditor initial={{ name: "", description: "" }} busy={busy} submitLabel="Создать проект" onSubmit={handleCreateProject} />
        </div>
      </div></div>}

      {notice && <div className="toast" role="status">✓ {notice}</div>}
    </div>
  );
}

function ProjectEditor({ initial, busy, submitLabel, onSubmit }: {
  initial: ProjectInput; busy: boolean; submitLabel: string; onSubmit: (input: ProjectInput) => Promise<void>;
}) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void onSubmit({ name, description });
  }
  return <form className="project-editor" onSubmit={submit}>
    <label>Название<input maxLength={100} minLength={3} onChange={(event) => setName(event.target.value)} required value={name} /></label>
    <label>Описание<textarea maxLength={1000} onChange={(event) => setDescription(event.target.value)} rows={5} value={description} /></label>
    <button className="primary-button" disabled={busy} type="submit">{busy ? "Сохраняем…" : submitLabel}</button>
  </form>;
}

function LoginPrompt({ onLogin }: { onLogin: () => void }) {
  return <div className="empty-state">Войдите, чтобы открыть личный раздел.<div className="prompt-action"><button className="primary-button" onClick={onLogin} type="button">Войти</button></div></div>;
}

function ProjectNotFound({ loaded }: { loaded: boolean }) {
  return <div className="empty-state">{loaded ? "Проект не найден." : "Загружаем проект…"}
    {loaded && <div className="prompt-action"><NavLink className="primary-button" to="/projects">К каталогу проектов</NavLink></div>}
  </div>;
}

function StatusProgress({ label, total, value, color }: { label: string; total: number; value: number; color: string }) {
  const width = total === 0 ? 0 : Math.max(8, Math.round((value / total) * 100));
  return <div className="status-progress"><div><span>{label}</span><strong>{value}</strong></div><div className="progress-track"><i style={{ width: `${width}%`, backgroundColor: color }} /></div></div>;
}
