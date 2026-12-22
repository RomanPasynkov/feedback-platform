import { describe, expect, it } from "vitest";
import type { Post, Project, ProjectCatalog } from "../types";
import { catalogFilterOptions, catalogFilterValue, DEFAULT_POST_FILTERS, filterAndSortPosts } from "./postFilters";

function post(id: string, overrides: Partial<Post> = {}): Post {
  return {
    id, projectId: "first", authorId: "author", authorName: "Мария", authorAvatarId: null, title: id,
    description: "Описание", type: null, tags: [], status: null, score: 0,
    currentUserVote: 0, createdAt: "2026-10-10T12:00:00.000Z", ...overrides,
  };
}

const catalogs: Record<string, ProjectCatalog> = {
  first: {
    types: [{ key: "bug", name: "Ошибка", color: "#ffffff", position: 1, isInitial: false }],
    statuses: [{ key: "open", name: "Открыто", color: "#ffffff", position: 1, isInitial: false }],
    tags: [{ key: "ui", name: "Интерфейс", color: "#ffffff", position: 1, isInitial: false }],
  },
  second: {
    types: [{ key: "bug", name: "Баг", color: "#ffffff", position: 1, isInitial: false }],
    statuses: [], tags: [],
  },
};

describe("publication filters and sorting", () => {
  it("shows newest publications first without changing the original array", () => {
    const posts = [post("old", { createdAt: "2026-10-01T00:00:00Z" }), post("new")];
    expect(filterAndSortPosts(posts, DEFAULT_POST_FILTERS, catalogs).map((item) => item.id)).toEqual(["new", "old"]);
    expect(posts.map((item) => item.id)).toEqual(["old", "new"]);
  });

  it("combines type, status and tag filters and keeps catalog keys scoped to their project", () => {
    const posts = [post("match", { type: "bug", status: "open", tags: ["ui"] }),
      post("other-project", { projectId: "second", type: "bug", status: "open", tags: ["ui"] }),
      post("no-tag", { type: "bug", status: "open" })];
    const filters = { ...DEFAULT_POST_FILTERS, type: catalogFilterValue("first", "bug"),
      status: catalogFilterValue("first", "open"), tag: catalogFilterValue("first", "ui") };
    expect(filterAndSortPosts(posts, filters, catalogs).map((item) => item.id)).toEqual(["match"]);
  });

  it("can select publications without type, status and tags", () => {
    const posts = [post("empty"), post("has-type", { type: "bug" }),
      post("has-status", { status: "open" }), post("has-tag", { tags: ["ui"] })];
    expect(filterAndSortPosts(posts, { ...DEFAULT_POST_FILTERS, type: "none", status: "none", tag: "none" }, catalogs)
      .map((item) => item.id)).toEqual(["empty"]);
  });

  it("searches by displayed tag names and author names ignoring case and surrounding spaces", () => {
    const posts = [post("tagged", { tags: ["ui"] }), post("other", { authorName: "Иван" })];
    expect(filterAndSortPosts(posts, { ...DEFAULT_POST_FILTERS, query: "  ИНТЕРФЕЙС  " }, catalogs)
      .map((item) => item.id)).toEqual(["tagged"]);
    expect(filterAndSortPosts(posts, { ...DEFAULT_POST_FILTERS, query: "мария" }, catalogs)
      .map((item) => item.id)).toEqual(["tagged"]);
  });

  it("sorts ratings in both directions including negative scores and breaks ties by newest date", () => {
    const posts = [post("old-high", { score: 5, createdAt: "2026-10-01T00:00:00Z" }),
      post("new-high", { score: 5 }), post("zero"), post("negative", { score: -2 })];
    expect(filterAndSortPosts(posts, { ...DEFAULT_POST_FILTERS, sort: "highest-score" }, catalogs)
      .map((item) => item.id)).toEqual(["new-high", "old-high", "zero", "negative"]);
    expect(filterAndSortPosts(posts, { ...DEFAULT_POST_FILTERS, sort: "lowest-score" }, catalogs)
      .map((item) => item.id)).toEqual(["negative", "zero", "new-high", "old-high"]);
  });

  it("can display the oldest publications first", () => {
    const posts = [post("new"), post("old", { createdAt: "2026-10-01T00:00:00Z" })];
    expect(filterAndSortPosts(posts, { ...DEFAULT_POST_FILTERS, sort: "oldest" }, catalogs)
      .map((item) => item.id)).toEqual(["old", "new"]);
  });

  it("does not confuse a catalog key called all with the option for all publications", () => {
    const posts = [post("all-key", { type: "all" }), post("empty")];
    expect(filterAndSortPosts(posts, { ...DEFAULT_POST_FILTERS, type: catalogFilterValue("first", "all") }, catalogs)
      .map((item) => item.id)).toEqual(["all-key"]);
  });

  it("labels global catalog options by project and keeps project options local", () => {
    const projects = [{ id: "first", name: "Первый" }, { id: "second", name: "Второй" }] as Project[];
    const posts = [post("one", { type: "bug" }), post("two", { projectId: "second", type: "bug" })];
    expect(catalogFilterOptions("types", posts, catalogs, projects)).toEqual([
      { value: "first:bug", label: "Ошибка · Первый" }, { value: "second:bug", label: "Баг · Второй" },
    ]);
    expect(catalogFilterOptions("types", posts, catalogs, projects, "first"))
      .toEqual([{ value: "first:bug", label: "Ошибка" }]);
  });
});
