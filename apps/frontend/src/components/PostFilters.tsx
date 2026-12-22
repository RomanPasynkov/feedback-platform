import type { Post, Project, ProjectCatalog } from "../types";
import { catalogFilterOptions, DEFAULT_POST_FILTERS, type PostFiltersState, type PostSort } from "../utils/postFilters";
import { AppSelect } from "./AppSelect";
import { Icon } from "./Icon";

interface PostFiltersProps {
  filters: PostFiltersState;
  onChange: (value: PostFiltersState) => void;
  posts: Post[];
  projects: Project[];
  catalogs: Record<string, ProjectCatalog>;
  projectId?: string;
}

export function PostFilters({ filters, onChange, posts, projects, catalogs, projectId }: PostFiltersProps) {
  const active = filters.query !== "" || filters.status !== "all" || filters.type !== "all" || filters.tag !== "all" || filters.sort !== "newest";
  return <div className="post-filters" role="search" aria-label="Поиск и фильтрация публикаций">
    <div className="post-filter-toolbar">
      <label className="search-field"><Icon name="search" /><input aria-label="Поиск публикаций" onChange={(event) => onChange({ ...filters, query: event.target.value })} placeholder="Найти публикацию…" type="search" value={filters.query} /></label>
      <div className="post-filter-field"><span>Сортировка</span><AppSelect ariaLabel="Сортировка публикаций" value={filters.sort} onChange={(value) => onChange({ ...filters, sort: value as PostSort })}
        options={[{ value: "newest", label: "Сначала новые" }, { value: "oldest", label: "Сначала старые" }, { value: "highest-score", label: "С высоким рейтингом" }, { value: "lowest-score", label: "С низким рейтингом" }]} /></div>
    </div>
    <div className="post-filter-fields">
      <div className="post-filter-field"><span>Статус</span><AppSelect ariaLabel="Фильтр по статусу" value={filters.status} onChange={(status) => onChange({ ...filters, status })}
        options={[{ value: "all", label: "Все статусы" }, { value: "none", label: "Без статуса" }, ...catalogFilterOptions("statuses", posts, catalogs, projects, projectId)]} /></div>
      <div className="post-filter-field"><span>Тип</span><AppSelect ariaLabel="Фильтр по типу" value={filters.type} onChange={(type) => onChange({ ...filters, type })}
        options={[{ value: "all", label: "Все типы" }, { value: "none", label: "Без типа" }, ...catalogFilterOptions("types", posts, catalogs, projects, projectId)]} /></div>
      <div className="post-filter-field"><span>Тег</span><AppSelect ariaLabel="Фильтр по тегу" value={filters.tag} onChange={(tag) => onChange({ ...filters, tag })}
        options={[{ value: "all", label: "Все теги" }, { value: "none", label: "Без тегов" }, ...catalogFilterOptions("tags", posts, catalogs, projects, projectId)]} /></div>
    </div>
    {active && <button className="post-filter-reset" onClick={() => onChange(DEFAULT_POST_FILTERS)} type="button">Сбросить фильтры и сортировку</button>}
  </div>;
}
