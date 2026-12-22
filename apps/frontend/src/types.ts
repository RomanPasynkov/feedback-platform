export type PermissionKey =
  | "project.manage"
  | "project.roles.manage"
  | "project.roles.assign"
  | "project.catalog.manage"
  | "project.posts.status.manage"
  | "project.posts.classification.manage"
  | "project.posts.delete"
  | "project.comments.delete";

export const permissionLabels: Record<PermissionKey, string> = {
  "project.manage": "Настройки проекта",
  "project.roles.manage": "Управление ролями",
  "project.roles.assign": "Назначение ролей",
  "project.catalog.manage": "Типы, статусы и теги",
  "project.posts.status.manage": "Статусы публикаций",
  "project.posts.classification.manage": "Типы и теги публикаций",
  "project.posts.delete": "Удаление чужих публикаций",
  "project.comments.delete": "Удаление чужих комментариев",
};

export interface Post {
  id: string;
  projectId: string;
  authorId: string | null;
  authorName: string | null;
  authorAvatarId: string | null;
  title: string;
  description: string;
  type: string | null;
  tags: string[];
  status: string | null;
  score: number;
  currentUserVote: -1 | 0 | 1;
  createdAt: string;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string | null;
  authorName: string | null;
  authorAvatarId: string | null;
  body: string;
  createdAt: string;
  editedAt: string | null;
  score: number;
  currentUserVote: -1 | 0 | 1;
}

export interface CreatePostInput {
  title: string;
  description: string;
  type: string | null;
  tags: string[];
}

export type AvatarKind = "users" | "projects";

export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarId: string | null;
}

export interface RegisterInput {
  email: string;
  displayName: string;
  password: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  avatarId: string | null;
  ownerId: string | null;
  memberCount: number;
  isMember: boolean;
  isOwner: boolean;
  topRole: { name: string; color: string } | null;
  requirePostType: boolean;
  requirePostTag: boolean;
  createdAt: string;
}

export interface ProjectInput {
  name: string;
  description: string;
}

export interface ModerationWordRule {
  text: string;
  match: "whole" | "prefix" | "suffix" | "contains";
  caseSensitive: boolean;
}

export interface PostModerationSettings {
  words: { enabled: boolean; rules: ModerationWordRule[] };
  rate: { enabled: boolean; maxPosts: number; windowMinutes: number };
  duplicates: { enabled: boolean; windowHours: number };
}

export interface ProjectMember {
  id: string;
  displayName: string;
  avatarId: string | null;
  joinedAt: string;
  isOwner: boolean;
  roleIds: string[];
}

export interface ProjectRole {
  id: string;
  projectId: string;
  name: string;
  color: string;
  position: number;
  permissions: PermissionKey[];
}

export interface RoleInput {
  name: string;
  color: string;
  permissions: PermissionKey[];
}

export interface CatalogItem {
  key: string;
  name: string;
  color: string;
  position: number;
  isInitial: boolean;
}

export interface ProjectCatalog {
  types: CatalogItem[];
  statuses: CatalogItem[];
  tags: CatalogItem[];
}

export type CatalogKind = keyof ProjectCatalog;

export interface CatalogItemInput {
  name: string;
  color: string;
  isInitial?: boolean;
}

export interface Notification {
  id: string;
  text: string;
  projectId: string | null;
  readAt: string | null;
  createdAt: string;
}
