import { type FormEvent, useState } from "react";
import type { CatalogItem, CatalogItemInput, CatalogKind, ProjectCatalog } from "../types";

const sections: { kind: CatalogKind; title: string; hint: string }[] = [
  { kind: "types", title: "Типы обращений", hint: "Определяют, с чем обратился автор." },
  { kind: "statuses", title: "Статусы", hint: "Начальный статус необязателен. Если он выбран, новые публикации получат его автоматически; иначе они будут без статуса." },
  { kind: "tags", title: "Теги", hint: "Помогают группировать публикации по темам." },
];

interface Props {
  catalog: ProjectCatalog;
  canManage: boolean;
  requirePostType: boolean;
  requirePostTag: boolean;
  onSaveRequirements: (requireType: boolean, requireTag: boolean) => Promise<void>;
  onCreate: (kind: CatalogKind, input: CatalogItemInput) => Promise<void>;
  onUpdate: (kind: CatalogKind, key: string, input: CatalogItemInput) => Promise<void>;
  onDelete: (kind: CatalogKind, key: string) => Promise<void>;
}

export function ProjectCatalogEditor({ catalog, canManage, requirePostType, requirePostTag,
  onSaveRequirements, onCreate, onUpdate, onDelete }: Props) {
  const [savingRequirements, setSavingRequirements] = useState(false);

  async function changeRequirement(kind: "types" | "tags", checked: boolean): Promise<void> {
    if (savingRequirements) return;
    setSavingRequirements(true);
    try {
      await onSaveRequirements(kind === "types" ? checked : requirePostType,
        kind === "tags" ? checked : requirePostTag);
    } catch { /* Parent shows the API error; the controlled checkbox stays unchanged. */ }
    finally { setSavingRequirements(false); }
  }

  return <div className="management-grid">
    {sections.map((section) => <CatalogSection key={section.kind} {...section} items={catalog[section.kind]}
      canManage={canManage} required={section.kind === "types" ? requirePostType : section.kind === "tags" ? requirePostTag : false}
      savingRequirements={savingRequirements} onChangeRequirement={(checked) =>
        section.kind === "statuses" ? Promise.resolve() : changeRequirement(section.kind, checked)}
      onCreate={onCreate} onUpdate={onUpdate} onDelete={onDelete} />)}
  </div>;
}

function CatalogSection({ kind, title, hint, items, canManage, required, savingRequirements,
  onChangeRequirement, onCreate, onUpdate, onDelete }: {
  kind: CatalogKind; title: string; hint: string; items: CatalogItem[]; canManage: boolean;
  required: boolean; savingRequirements: boolean; onChangeRequirement: (checked: boolean) => Promise<void>;
  onCreate: Props["onCreate"]; onUpdate: Props["onUpdate"]; onDelete: Props["onDelete"];
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#9B87FF");
  const [isInitial, setIsInitial] = useState(false);
  const [busy, setBusy] = useState(false);

  function start(item?: CatalogItem): void {
    setEditing(item?.key ?? "new");
    setName(item?.name ?? "");
    setColor(item?.color ?? "#9B87FF");
    setIsInitial(item?.isInitial ?? false);
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const input = { name, color, ...(kind === "statuses" ? { isInitial } : {}) };
      if (editing === "new") await onCreate(kind, input);
      else await onUpdate(kind, editing, input);
      setEditing(null);
    } catch { /* Parent shows the API error. */ }
    finally { setBusy(false); }
  }

  return <section className="simple-panel management-panel">
    <div className="panel-heading"><h2>{title}</h2>{canManage && <button className="small-button" onClick={() => start()} type="button">Добавить</button>}</div>
    <p className="panel-muted">{hint}</p>
    {kind !== "statuses" && <div className="catalog-requirement">
      <label className="checkbox-line"><input checked={required}
        disabled={!canManage || savingRequirements || (!required && items.length === 0)}
        onChange={(event) => void onChangeRequirement(event.target.checked)} type="checkbox" />
        {kind === "types" ? "Тип обязателен при публикации" : "Нужен хотя бы один тег"}</label>
      {canManage && items.length === 0 && <p className="panel-muted">
        {kind === "types" ? "Сначала добавьте тип, чтобы сделать его обязательным." : "Сначала добавьте тег, чтобы сделать его обязательным."}
      </p>}
    </div>}
    {items.length ? <div className="management-list">{items.map((item) => <div className="management-item" key={item.key}>
      <span className="color-dot" style={{ backgroundColor: item.color }} />
      <strong>{item.name}</strong>
      {kind === "statuses" && item.isInitial && <span className="subtle-badge">Начальный</span>}
      {canManage && <div className="management-actions">
        <button onClick={() => start(item)} type="button">Изменить</button>
        <button className="danger-link" onClick={() => {
          if (window.confirm(`Удалить «${item.name}»? Используемые элементы удалить нельзя.`)) void onDelete(kind, item.key).catch(() => {});
        }} type="button">Удалить</button>
      </div>}
    </div>)}</div> : <p className="panel-muted">Пока пусто.</p>}
    {canManage && editing && <form className="inline-editor" onSubmit={(event) => void submit(event)}>
      <label>Название<input autoFocus maxLength={60} minLength={1} onChange={(event) => setName(event.target.value)} required value={name} /></label>
      <div className="color-field"><span>Цвет</span><input aria-label={`Цвет: ${title.toLowerCase()}`} onChange={(event) => setColor(event.target.value)} type="color" value={color} /></div>
      {kind === "statuses" && <label className="checkbox-line"><input checked={isInitial}
        onChange={(event) => setIsInitial(event.target.checked)} type="checkbox" />Начальный статус для новых публикаций</label>}
      <div className="form-actions"><button className="secondary-button" onClick={() => setEditing(null)} type="button">Отмена</button>
        <button className="primary-button" disabled={busy} type="submit">{busy ? "Сохраняем…" : "Сохранить"}</button></div>
    </form>}
  </section>;
}
