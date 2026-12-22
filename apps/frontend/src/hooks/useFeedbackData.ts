import { useEffect, useState } from "react";
import {
  getAllPosts, getCurrentUser, getMyPosts, getNotifications, getPost, getPosts,
  getProjectCatalog, getProjectMembers, getProjectPermissions, getProjectRoles, getProjects,
} from "../api";
import type { Page } from "../routing";
import type { Notification, PermissionKey, Post, Project, ProjectCatalog, ProjectMember, ProjectRole, User } from "../types";

export const EMPTY_CATALOG: ProjectCatalog = { types: [], statuses: [], tags: [] };

export function useFeedbackData(page: Page, routeProjectId: string | undefined, routePostId: string | undefined, onError: (reason: unknown) => void) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(() => localStorage.getItem("feedback.projectId") ?? "");
  const [posts, setPosts] = useState<Post[]>([]);
  const [postDetails, setPostDetails] = useState<{ postId: string; projectId: string; post?: Post; error?: string } | null>(null);
  const [globalPosts, setGlobalPosts] = useState<Post[]>([]);
  const [globalPostsLoading, setGlobalPostsLoading] = useState(true);
  const [globalPostsFailed, setGlobalPostsFailed] = useState(false);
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
  const projectId = routeProjectId ?? selectedProjectId;
  const project = projects.find((item) => item.id === routeProjectId);
  const catalog = project ? catalogs[project.id] ?? EMPTY_CATALOG : EMPTY_CATALOG;
  const showGlobalPosts = page === "home" || page === "global-feed";

  useEffect(() => {
    if (routeProjectId && projects.some((item) => item.id === routeProjectId)) setSelectedProjectId(routeProjectId);
  }, [routeProjectId, projects]);

  useEffect(() => {
    if (selectedProjectId) localStorage.setItem("feedback.projectId", selectedProjectId);
    else localStorage.removeItem("feedback.projectId");
  }, [selectedProjectId]);

  useEffect(() => {
    let current = true;
    getCurrentUser().then((value) => { if (current) setUser(value); })
      .catch((reason) => { if (current) onError(reason); })
      .finally(() => { if (current) setAuthLoading(false); });
    return () => { current = false; };
  }, [onError]);

  useEffect(() => {
    let current = true;
    setPermissionsByProject({});
    getProjects().then((items) => {
      if (!current) return;
      setProjects(items);
      setSelectedProjectId((id) => items.some((item) => item.id === id) ? id : items[0]?.id ?? "");
      void Promise.all(items.map(async (item) => [item.id, await getProjectCatalog(item.id)] as const))
        .then((entries) => { if (current) setCatalogs(Object.fromEntries(entries)); })
        .catch((reason) => { if (current) onError(reason); });
      void Promise.all(items.map(async (item) => [item.id, await getProjectPermissions(item.id)] as const))
        .then((entries) => { if (current) setPermissionsByProject(Object.fromEntries(entries)); })
        .catch((reason) => { if (current) onError(reason); });
    }).catch((reason) => { if (current) onError(reason); })
      .finally(() => { if (current) setProjectsLoaded(true); });
    return () => { current = false; };
  }, [user, onError]);

  useEffect(() => {
    setPosts([]);
    if (!project || routePostId) { setLoading(false); return; }
    let current = true;
    setLoading(true);
    getPosts(project.id).then((items) => { if (current) setPosts(items); })
      .catch((reason) => { if (current) onError(reason); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [project?.id, routePostId, user, onError]);

  useEffect(() => {
    setPostDetails(null);
    if (!routeProjectId || !routePostId) return;
    let current = true;
    const route = { projectId: routeProjectId, postId: routePostId };
    getPost(routePostId).then((post) => {
      if (!current) return;
      setPostDetails(post.projectId === routeProjectId ? { ...route, post } : { ...route, error: "Публикация не найдена" });
    }).catch((reason: unknown) => {
      if (current) setPostDetails({ ...route, error: reason instanceof Error ? reason.message : "Не удалось загрузить публикацию" });
    });
    return () => { current = false; };
  }, [routeProjectId, routePostId, user?.id]);

  useEffect(() => {
    let current = true;
    setPermissions([]); setRoles([]); setMembers([]);
    if (project) {
      getProjectPermissions(project.id).then((value) => { if (current) {
        setPermissions(value);
        setPermissionsByProject((all) => ({ ...all, [project.id]: value }));
      } }).catch((reason) => { if (current) onError(reason); });
      getProjectRoles(project.id).then((value) => { if (current) setRoles(value); })
        .catch((reason) => { if (current) onError(reason); });
      getProjectMembers(project.id).then((value) => { if (current) setMembers(value); })
        .catch((reason) => { if (current) onError(reason); });
    }
    return () => { current = false; };
  }, [project?.id, user, projects.length, onError]);

  useEffect(() => {
    let current = true;
    if (page === "members" && project) {
      getProjectMembers(project.id).then((value) => { if (current) setMembers(value); })
        .catch((reason) => { if (current) onError(reason); });
    }
    if (page === "my-posts" && user) {
      getMyPosts().then((value) => { if (current) setMyPosts(value); })
        .catch((reason) => { if (current) onError(reason); });
    }
    if (page === "notifications" && user) {
      getNotifications().then((value) => { if (current) setNotifications(value); })
        .catch((reason) => { if (current) onError(reason); });
    }
    return () => { current = false; };
  }, [page, project?.id, user, onError]);

  useEffect(() => {
    if (!showGlobalPosts) return;
    let current = true;
    setGlobalPostsLoading(true);
    setGlobalPostsFailed(false);
    getAllPosts().then((items) => { if (current) setGlobalPosts(items); })
      .catch((reason) => { if (current) { setGlobalPostsFailed(true); onError(reason); } })
      .finally(() => { if (current) setGlobalPostsLoading(false); });
    return () => { current = false; };
  }, [showGlobalPosts, user, onError]);

  return {
    projects, setProjects, projectsLoaded, selectedProjectId, setSelectedProjectId, projectId, project, catalog,
    posts, setPosts, globalPosts, setGlobalPosts, globalPostsLoading, globalPostsFailed, myPosts, setMyPosts,
    postDetails: postDetails?.postId === routePostId && postDetails?.projectId === routeProjectId ? postDetails : null,
    setPostDetails,
    members, setMembers, roles, setRoles, permissions, setPermissions, permissionsByProject, setPermissionsByProject,
    catalogs, setCatalogs, notifications, setNotifications, user, setUser, authLoading, loading,
  };
}
