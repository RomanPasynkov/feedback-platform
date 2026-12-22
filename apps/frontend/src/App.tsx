import { useCallback, useEffect, useState } from "react";
import { matchPath, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  changeAccountAvatar, changePostStatus, changeProjectAvatar, createCatalogItem, createPost, createProject, createProjectRole,
  deleteCatalogItem, deletePost, deleteProjectRole, getProjectCatalog, getProjectMembers,
  getProjectPermissions, getProjectRoles, getProjects, joinProject, logout, markNotificationRead,
  reorderProjectRoles, setMemberRoles, updateCatalogItem, updatePostClassification, updatePostContent,
  updatePostRequirements, updateProject, updateProjectRole, voteForPost,
} from "./api";
import { AuthForm } from "./components/AuthForm";
import { Avatar } from "./components/Avatar";
import { CommentsSection } from "./components/CommentsSection";
import { CreatePostForm } from "./components/CreatePostForm";
import { EditPostForm } from "./components/EditPostForm";
import { Icon } from "./components/Icon";
import { PostCard } from "./components/PostCard";
import { ProfileMenu } from "./components/ProfileMenu";
import { ProjectEditor } from "./components/ProjectEditor";
import { ProjectNotFound } from "./components/ProjectNotFound";
import { EMPTY_CATALOG, useFeedbackData } from "./hooks/useFeedbackData";
import { GlobalFeedPage } from "./pages/GlobalFeedPage";
import { HomePage } from "./pages/HomePage";
import { MyPostsPage } from "./pages/MyPostsPage";
import { MyProjectsPage } from "./pages/MyProjectsPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { ProfileSettingsPage } from "./pages/ProfileSettingsPage";
import { PostDetailsPage } from "./pages/PostDetailsPage";
import { ProjectMembersPage } from "./pages/ProjectMembersPage";
import { ProjectPostsPage } from "./pages/ProjectPostsPage";
import { ProjectSettingsPage } from "./pages/ProjectSettingsPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { pageFromPath, pagePath, POST_DETAILS_ROUTE, postPath } from "./routing";
import type { CatalogItemInput, CatalogKind, CreatePostInput, PermissionKey, Post, ProjectInput, RoleInput, User } from "./types";

export function App() {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const page = pageFromPath(location.pathname);
  const postRoute = matchPath(POST_DETAILS_ROUTE, location.pathname);
  const routePostId = postRoute?.params.postId;
  const routeProjectId = postRoute?.params.projectId ?? matchPath("/projects/:projectId/:section", location.pathname)?.params.projectId;
  const [busy, setBusy] = useState(false);
  const [busyPostId, setBusyPostId] = useState<string>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [formOpen, setFormOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(() => new URLSearchParams(window.location.search).has("reset"));
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [createProjectAfterLogin, setCreateProjectAfterLogin] = useState(false);
  const [editPost, setEditPost] = useState<{ post: Post; mode: "content" | "classification" } | null>(null);
  const showError = useCallback((reason: unknown) => {
    setError(reason instanceof Error ? reason.message : "Произошла неизвестная ошибка");
  }, []);
  const {
    projects, setProjects, projectsLoaded, setSelectedProjectId, projectId, project, catalog,
    posts, setPosts, globalPosts, setGlobalPosts, globalPostsLoading, globalPostsFailed, myPosts, setMyPosts,
    postDetails, setPostDetails,
    members, setMembers, roles, setRoles, permissions, setPermissions, permissionsByProject, setPermissionsByProject,
    catalogs, setCatalogs, notifications, setNotifications, user, setUser, authLoading, loading,
  } = useFeedbackData(page, routeProjectId, routePostId, showError);

  useEffect(() => {
    setError(undefined);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  function showNotice(message: string): void {
    setNotice(message);
    window.setTimeout(() => setNotice(undefined), 3000);
  }

  function requireLogin(action: () => void): void {
    if (user) action(); else setAuthOpen(true);
  }

  function openProjectForm(): void {
    if (user) {
      setProjectFormOpen(true);
    } else {
      setCreateProjectAfterLogin(true);
      setAuthOpen(true);
    }
  }

  function closeAuth(): void {
    setCreateProjectAfterLogin(false);
    setAuthOpen(false);
  }

  function selectProject(id: string): void {
    setSelectedProjectId(id);
    routerNavigate(pagePath("feed", id));
  }

  function handleAuthSuccess(nextUser: User): void {
    setUser(nextUser);
    if (createProjectAfterLogin) setProjectFormOpen(true);
    closeAuth();
    showNotice(`Вы вошли как ${nextUser.displayName}`);
  }

  function handleProfileUpdate(updated: User): void {
    setUser((current) => current?.id === updated.id ? { ...updated, avatarId: current.avatarId } : current);
  }

  async function handleAccountAvatarChange(file: File | null): Promise<void> {
    const userId = user?.id;
    const avatarId = await changeAccountAvatar(file);
    setUser((current) => current && current.id === userId ? { ...current, avatarId } : current);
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
      showNotice("Публикация создана");
      void getProjects().then(setProjects, showError);
    }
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
    if (!window.confirm(`Безвозвратно удалить публикацию «${post.title}» вместе с её комментариями?`)) return;
    setBusyPostId(post.id);
    try {
      await deletePost(post.id);
      setPosts((current) => current.filter((item) => item.id !== post.id));
      setMyPosts((current) => current.filter((item) => item.id !== post.id));
      setGlobalPosts((current) => current.filter((item) => item.id !== post.id));
      if (routePostId === post.id) routerNavigate(pagePath("feed", post.projectId), { replace: true });
      showNotice("Публикация удалена");
    } catch (reason) { showError(reason); }
    finally { setBusyPostId(undefined); }
  }

  function replacePost(updated: Post): void {
    setPostDetails((current) => current?.post?.id === updated.id ? { ...current, post: updated } : current);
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
      setProjects((current) => current.map((item) => item.id === updated.id ? { ...updated, avatarId: item.avatarId } : item));
      showNotice("Настройки проекта сохранены");
    } catch (reason) { showError(reason); }
    finally { setBusy(false); }
  }

  async function handleProjectAvatarChange(id: string, file: File | null): Promise<void> {
    const avatarId = await changeProjectAvatar(id, file);
    setProjects((current) => current.map((item) => item.id === id ? { ...item, avatarId } : item));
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

  function renderPostCard(post: Post, isDetail = false) {
    const owner = projects.find((item) => item.id === post.projectId)?.isOwner ?? false;
    const granted = post.projectId === project?.id ? permissions : (permissionsByProject[post.projectId] ?? []);
    const allows = (permission: PermissionKey) => owner || granted.includes(permission);
    const discussionPath = isDetail ? undefined : postPath(post.projectId, post.id);
    return <PostCard busy={busyPostId === post.id}
      discussionPath={discussionPath}
      canChangeStatus={allows("project.posts.status.manage")}
      canClassify={allows("project.posts.classification.manage")}
      canEdit={post.authorId === user?.id}
      canDelete={allows("project.posts.delete") || post.authorId === user?.id}
      catalog={catalogs[post.projectId]} onStatusChange={handleStatusChange} onVote={handleVote}
      onEdit={(item) => setEditPost({ post: item, mode: "content" })}
      onClassification={(item) => setEditPost({ post: item, mode: "classification" })}
      onDelete={handleDeletePost} post={post}>
      {discussionPath && <CommentsSection key={`${post.id}:${user?.id ?? "guest"}`} postId={post.id} userId={user?.id}
        previewPath={discussionPath} canDeleteOthers={allows("project.comments.delete")} onLogin={() => setAuthOpen(true)} />}
    </PostCard>;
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
              <div><p className="eyebrow">Проект</p>
                <div className="project-hero-title">
                  <Avatar className="project-hero-avatar" id={project.avatarId} kind="projects" name={project.name} />
                  <h1>{project.name}</h1>
                </div>
                <p>{project.description}</p>
                <div className="hero-stats"><span><Icon name="users" size={16} />{project.memberCount} участников</span>{!routePostId && <span><Icon name="message" size={16} />{posts.length} публикаций</span>}</div>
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
            <Route path="/" element={<HomePage posts={globalPosts} projects={projects} loading={globalPostsLoading}
              failed={globalPostsFailed} authLoading={authLoading} onCreateProject={openProjectForm} />} />
            <Route path="/feed" element={<GlobalFeedPage posts={globalPosts} projects={projects} catalogs={catalogs} loading={globalPostsLoading} renderPost={renderPostCard} onProjectSelect={selectProject} />} />
            <Route path="/projects" element={<ProjectsPage projects={projects} loaded={projectsLoaded} user={user} onCreate={openProjectForm} onLogin={() => setAuthOpen(true)} onSelect={selectProject} onJoin={handleJoin} />} />
            <Route path="/my/projects" element={<MyProjectsPage projects={projects} loaded={projectsLoaded} user={user} onCreate={openProjectForm} onLogin={() => setAuthOpen(true)} onSelect={selectProject} onJoin={handleJoin} />} />
            <Route path="/projects/:projectId/posts" element={project ?
              <ProjectPostsPage key={project.id} project={project} catalog={catalog} posts={posts} projects={projects} catalogs={catalogs} loading={loading} renderPost={renderPostCard} onJoin={handleJoin} /> : <ProjectNotFound loaded={projectsLoaded} />} />
            <Route path={POST_DETAILS_ROUTE} element={project ?
              <PostDetailsPage projectId={project.id} post={postDetails?.post} error={postDetails?.error} userId={user?.id}
                canDeleteOthers={project.isOwner || permissions.includes("project.comments.delete")}
                renderPost={(post) => renderPostCard(post, true)} onLogin={() => setAuthOpen(true)} /> : <ProjectNotFound loaded={projectsLoaded} />} />
            <Route path="/projects/:projectId/about" element={project ? <Navigate to={pagePath("feed", project.id)} replace /> : <ProjectNotFound loaded={projectsLoaded} />} />
            <Route path="/projects/:projectId/members" element={project ?
              <ProjectMembersPage key={project.id} project={project} user={user} members={members} roles={roles} permissions={permissions}
                onJoin={handleJoin} onMemberRoles={handleMemberRoles} onCreateRole={handleRoleCreate} onUpdateRole={handleRoleUpdate} onDeleteRole={handleRoleDelete} onReorderRoles={handleRoleReorder} /> : <ProjectNotFound loaded={projectsLoaded} />} />
            <Route path="/projects/:projectId/settings" element={project ?
              <ProjectSettingsPage key={project.id} project={project} catalog={catalog} permissions={permissions} busy={busy}
                onSaveProject={handleSaveProject} onAvatarChange={handleProjectAvatarChange} onJoin={handleJoin} onSaveRequirements={handleSavePostRequirements} onCreateItem={handleCatalogCreate} onUpdateItem={handleCatalogUpdate} onDeleteItem={handleCatalogDelete} /> : <ProjectNotFound loaded={projectsLoaded} />} />
            <Route path="/my/posts" element={<MyPostsPage key={user?.id ?? "guest"} user={user} onLogin={() => setAuthOpen(true)} posts={myPosts} projects={projects} catalogs={catalogs} renderPost={renderPostCard} onProjectSelect={selectProject} />} />
            <Route path="/notifications" element={<NotificationsPage user={user} notifications={notifications} onLogin={() => setAuthOpen(true)} onRead={handleReadNotification} />} />
            <Route path="/profile/settings" element={<ProfileSettingsPage user={user} onLogin={() => setAuthOpen(true)}
              onUpdated={handleProfileUpdate} onAvatarChange={handleAccountAvatarChange} />} />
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

      {authOpen && <div className="modal-backdrop" onMouseDown={closeAuth} role="presentation"><div aria-labelledby="auth-title" aria-modal="true" className="modal auth-modal" onMouseDown={(event) => event.stopPropagation()} role="dialog">
        <button aria-label="Закрыть форму" className="modal-close" onClick={closeAuth} type="button"><Icon name="close" /></button>
        <AuthForm initialResetToken={new URLSearchParams(window.location.search).get("reset") ?? undefined}
          onCancel={closeAuth} onSuccess={handleAuthSuccess} />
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
