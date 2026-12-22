import type { AvatarKind, CatalogItem, CatalogItemInput, CatalogKind, CreatePostInput, Notification, PermissionKey, Post, PostComment, PostModerationSettings, Project, ProjectCatalog, ProjectInput, ProjectMember, ProjectRole, RegisterInput, RoleInput, User } from "./types";

const API_URL = import.meta.env.VITE_API_URL ?? `http://${window.location.hostname}:3000/api`;

interface ApiErrorBody {
  message?: string | string[];
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    const message = Array.isArray(body.message)
      ? body.message.join("; ")
      : body.message;
    throw new Error(message ?? `Ошибка API: ${response.status}`);
  }

  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export function getPosts(projectId: string): Promise<Post[]> {
  return request<Post[]>(`/posts?projectId=${encodeURIComponent(projectId)}`);
}

export function getAllPosts(): Promise<Post[]> {
  return request<Post[]>("/posts");
}

export function getPost(postId: string): Promise<Post> {
  return request<Post>(`/posts/${postId}`);
}

export function getComments(postId: string, options: { limit?: number; signal?: AbortSignal } = {}): Promise<PostComment[]> {
  const suffix = options.limit === undefined ? "" : `?limit=${options.limit}`;
  return request<PostComment[]>(`/posts/${postId}/comments${suffix}`, { signal: options.signal });
}

export function createComment(postId: string, body: string): Promise<PostComment> {
  return request<PostComment>(`/posts/${postId}/comments`, { method: "POST", body: JSON.stringify({ body }) });
}

export function updateComment(postId: string, commentId: string, body: string): Promise<PostComment> {
  return request<PostComment>(`/posts/${postId}/comments/${commentId}`, { method: "PATCH", body: JSON.stringify({ body }) });
}

export function voteForComment(postId: string, commentId: string, value: -1 | 0 | 1): Promise<PostComment> {
  return request<PostComment>(`/posts/${postId}/comments/${commentId}/vote`, { method: "POST", body: JSON.stringify({ value }) });
}

export function deleteComment(postId: string, commentId: string): Promise<void> {
  return request<void>(`/posts/${postId}/comments/${commentId}`, { method: "DELETE" });
}

export function getMyPosts(): Promise<Post[]> {
  return request<Post[]>("/posts?mine=true");
}

export function createPost(input: CreatePostInput, projectId: string): Promise<Post> {
  return request<Post>("/posts", {
    method: "POST",
    body: JSON.stringify({ ...input, projectId }),
  });
}

export function voteForPost(postId: string, value: -1 | 0 | 1): Promise<Post> {
  return request<Post>(`/posts/${postId}/vote`, {
    method: "POST",
    body: JSON.stringify({ value }),
  });
}

export function changePostStatus(postId: string, status: string | null): Promise<Post> {
  return request<Post>(`/posts/${postId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function updatePostContent(postId: string, title: string, description: string): Promise<Post> {
  return request<Post>(`/posts/${postId}/content`, { method: "PATCH", body: JSON.stringify({ title, description }) });
}

export function updatePostClassification(postId: string, type: string | null, tags: string[]): Promise<Post> {
  return request<Post>(`/posts/${postId}/classification`, { method: "PATCH", body: JSON.stringify({ type, tags }) });
}

export function deletePost(postId: string): Promise<void> {
  return request<void>(`/posts/${postId}`, { method: "DELETE" });
}

export function getCurrentUser(): Promise<User | null> {
  return request<User | null>("/auth/me");
}

export function avatarUrl(kind: AvatarKind, id: string): string {
  return `${API_URL}/avatars/${kind}/${id}`;
}

export function changeAccountAvatar(file: File | null): Promise<string | null> {
  return changeAvatar("/avatars/me", file);
}

export function changeProjectAvatar(projectId: string, file: File | null): Promise<string | null> {
  return changeAvatar(`/avatars/projects/${projectId}`, file);
}

async function changeAvatar(path: string, file: File | null): Promise<string | null> {
  if (!file) {
    await request<void>(path, { method: "DELETE" });
    return null;
  }
  const { avatarId } = await request<{ avatarId: string }>(path, {
    method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: file,
  });
  return avatarId;
}

export function register(input: RegisterInput): Promise<User> {
  return request<User>("/auth/register", { method: "POST", body: JSON.stringify(input) });
}

export function login(email: string, password: string): Promise<User> {
  return request<User>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
}

export function logout(): Promise<void> {
  return request<void>("/auth/logout", { method: "POST", body: "{}" });
}

export function updateAccountProfile(displayName: string, email: string, currentPassword?: string): Promise<User> {
  return request<User>("/auth/profile", { method: "PATCH", body: JSON.stringify({ displayName, email, ...(currentPassword ? { currentPassword } : {}) }) });
}

export function changeAccountPassword(currentPassword: string, newPassword: string): Promise<void> {
  return request<void>("/auth/password", { method: "PATCH", body: JSON.stringify({ currentPassword, newPassword }) });
}

export function requestPasswordReset(email: string): Promise<{ message: string; resetUrl?: string }> {
  return request<{ message: string; resetUrl?: string }>("/auth/password-reset/request", {
    method: "POST", body: JSON.stringify({ email }),
  });
}

export function confirmPasswordReset(token: string, password: string): Promise<void> {
  return request<void>("/auth/password-reset/confirm", {
    method: "POST", body: JSON.stringify({ token, password }),
  });
}

export function getProjects(): Promise<Project[]> {
  return request<Project[]>("/projects");
}

export function createProject(input: ProjectInput): Promise<Project> {
  return request<Project>("/projects", { method: "POST", body: JSON.stringify(input) });
}

export function updateProject(id: string, input: ProjectInput): Promise<Project> {
  return request<Project>(`/projects/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function getPostModeration(id: string, signal?: AbortSignal): Promise<PostModerationSettings> {
  return request<PostModerationSettings>(`/projects/${id}/moderation`, { signal });
}

export function savePostModeration(id: string, settings: PostModerationSettings): Promise<PostModerationSettings> {
  return request<PostModerationSettings>(`/projects/${id}/moderation`, { method: "PUT", body: JSON.stringify(settings) });
}

export function joinProject(id: string): Promise<Project> {
  return request<Project>(`/projects/${id}/join`, { method: "POST", body: "{}" });
}

export function getProjectMembers(id: string): Promise<ProjectMember[]> {
  return request<ProjectMember[]>(`/projects/${id}/members`);
}

export function getProjectPermissions(id: string): Promise<PermissionKey[]> {
  return request<PermissionKey[]>(`/projects/${id}/permissions`);
}

export function getProjectRoles(id: string): Promise<ProjectRole[]> {
  return request<ProjectRole[]>(`/projects/${id}/roles`);
}

export function createProjectRole(id: string, input: RoleInput): Promise<ProjectRole> {
  return request<ProjectRole>(`/projects/${id}/roles`, { method: "POST", body: JSON.stringify(input) });
}

export function updateProjectRole(id: string, roleId: string, input: RoleInput): Promise<ProjectRole> {
  return request<ProjectRole>(`/projects/${id}/roles/${roleId}`, { method: "PUT", body: JSON.stringify(input) });
}

export function reorderProjectRoles(id: string, roleIds: string[]): Promise<ProjectRole[]> {
  return request<ProjectRole[]>(`/projects/${id}/roles/order`, { method: "PUT", body: JSON.stringify({ roleIds }) });
}

export function deleteProjectRole(id: string, roleId: string): Promise<void> {
  return request<void>(`/projects/${id}/roles/${roleId}`, { method: "DELETE" });
}

export function setMemberRoles(id: string, memberId: string, roleIds: string[]): Promise<string[]> {
  return request<string[]>(`/projects/${id}/members/${memberId}/roles`, {
    method: "PUT", body: JSON.stringify({ roleIds }),
  });
}

export function getProjectCatalog(id: string): Promise<ProjectCatalog> {
  return request<ProjectCatalog>(`/projects/${id}/catalog`);
}

export function updatePostRequirements(id: string, requirePostType: boolean, requirePostTag: boolean): Promise<{ requirePostType: boolean; requirePostTag: boolean }> {
  return request(`/projects/${id}/post-requirements`, {
    method: "PATCH", body: JSON.stringify({ requirePostType, requirePostTag }),
  });
}

export function createCatalogItem(id: string, kind: CatalogKind, input: CatalogItemInput): Promise<CatalogItem> {
  return request<CatalogItem>(`/projects/${id}/catalog/${kind}`, { method: "POST", body: JSON.stringify(input) });
}

export function updateCatalogItem(id: string, kind: CatalogKind, key: string, input: CatalogItemInput): Promise<CatalogItem> {
  return request<CatalogItem>(`/projects/${id}/catalog/${kind}/${encodeURIComponent(key)}`, {
    method: "PATCH", body: JSON.stringify(input),
  });
}

export function deleteCatalogItem(id: string, kind: CatalogKind, key: string): Promise<void> {
  return request<void>(`/projects/${id}/catalog/${kind}/${encodeURIComponent(key)}`, { method: "DELETE" });
}

export function getNotifications(): Promise<Notification[]> {
  return request<Notification[]>("/notifications");
}

export function markNotificationRead(id: string): Promise<Notification> {
  return request<Notification>(`/notifications/${id}/read`, { method: "PATCH", body: "{}" });
}
