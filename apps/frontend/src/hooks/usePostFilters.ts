import { useMemo, useState } from "react";
import type { Post, ProjectCatalog } from "../types";
import { DEFAULT_POST_FILTERS, filterAndSortPosts } from "../utils/postFilters";

export function usePostFilters(posts: Post[], catalogs: Record<string, ProjectCatalog>) {
  const [filters, setFilters] = useState(DEFAULT_POST_FILTERS);
  const visiblePosts = useMemo(() => filterAndSortPosts(posts, filters, catalogs), [posts, filters, catalogs]);
  return { filters, setFilters, visiblePosts };
}
