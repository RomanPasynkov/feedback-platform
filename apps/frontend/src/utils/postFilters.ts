import type { CatalogKind, Post, Project, ProjectCatalog } from "../types";

export type PostSort = "newest" | "oldest" | "highest-score" | "lowest-score";
export interface PostFiltersState {
  query: string;
  status: string;
  type: string;
  tag: string;
  sort: PostSort;
}

export const DEFAULT_POST_FILTERS: PostFiltersState = {
  query: "", status: "all", type: "all", tag: "all", sort: "newest",
};

// The project ID keeps identically named catalog entries in different projects separate.
export function catalogFilterValue(projectId: string, key: string): string {
  return `${projectId}:${key}`;
}

function matchesValue(projectId: string, key: string | null, selected: string): boolean {
  return selected === "all" || (selected === "none" ? key === null : key !== null && catalogFilterValue(projectId, key) === selected);
}

export function filterAndSortPosts(posts: Post[], filters: PostFiltersState, catalogs: Record<string, ProjectCatalog>): Post[] {
  const query = filters.query.trim().toLocaleLowerCase("ru-RU");
  const result = posts.filter((post) => {
    if (!matchesValue(post.projectId, post.status, filters.status) || !matchesValue(post.projectId, post.type, filters.type)) return false;
    if (filters.tag === "none" && post.tags.length) return false;
    if (filters.tag !== "all" && filters.tag !== "none" && !post.tags.some((key) => catalogFilterValue(post.projectId, key) === filters.tag)) return false;
    const catalog = catalogs[post.projectId];
    const tagNames = post.tags.map((key) => catalog?.tags.find((item) => item.key === key)?.name ?? key);
    const text = [post.title, post.description, post.authorName ?? "", ...post.tags, ...tagNames].join(" ").toLocaleLowerCase("ru-RU");
    return text.includes(query);
  });
  const newestFirst = (a: Post, b: Post) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id);
  return result.sort((a, b) => {
    if (filters.sort === "oldest") return Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id);
    if (filters.sort === "highest-score") return b.score - a.score || newestFirst(a, b);
    if (filters.sort === "lowest-score") return a.score - b.score || newestFirst(a, b);
    return newestFirst(a, b);
  });
}

export function catalogFilterOptions(kind: CatalogKind, posts: Post[], catalogs: Record<string, ProjectCatalog>, projects: Project[], projectId?: string) {
  const ids = projectId ? [projectId] : [...new Set(posts.map((post) => post.projectId))];
  return ids.flatMap((id) => {
    const entries = new Map((catalogs[id]?.[kind] ?? []).map((item) => [item.key, item.name]));
    for (const post of posts.filter((item) => item.projectId === id)) {
      const keys = kind === "tags" ? post.tags : [kind === "types" ? post.type : post.status];
      for (const key of keys) if (key !== null && !entries.has(key)) entries.set(key, key);
    }
    const name = projects.find((item) => item.id === id)?.name ?? "Проект";
    return [...entries].map(([key, label]) => ({ value: catalogFilterValue(id, key), label: projectId ? label : `${label} · ${name}` }));
  });
}
