import { type FormEvent, useState } from "react";
import type { Post, ProjectCatalog } from "../types";
import { AppSelect } from "./AppSelect";

export function EditPostForm({ post, catalog, requireType, requireTag, mode, busy, onContent, onClassification, onCancel }: {
  post: Post; catalog: ProjectCatalog; requireType: boolean; requireTag: boolean;
  mode: "content" | "classification"; busy: boolean;
  onContent: (title: string, description: string) => Promise<void>;
  onClassification: (type: string | null, tags: string[]) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(post.title);
  const [description, setDescription] = useState(post.description);
  const [type, setType] = useState(post.type ?? "");
  const [tags, setTags] = useState<string[]>(post.tags);
  const [formError, setFormError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (mode === "classification" && requireType && !type) { setFormError("Выберите тип обращения."); return; }
    if (mode === "classification" && requireTag && tags.length === 0) { setFormError("Выберите хотя бы один тег."); return; }
    setFormError("");
    try {
      if (mode === "content") await onContent(title, description);
      else await onClassification(type || null, tags);
    } catch (reason) { setFormError(reason instanceof Error ? reason.message : "Не удалось сохранить публикацию."); }
  }

  return <form className="create-form" onSubmit={(event) => void submit(event)}>
    <div className="form-heading"><div><p className="eyebrow">Публикация</p><h2 id="edit-post-title">
      {mode === "content" ? "Изменить текст" : "Тип и теги"}</h2></div></div>
    {mode === "content" ? <>
      <label>Заголовок<input maxLength={120} minLength={3} onChange={(event) => setTitle(event.target.value)} required value={title} /></label>
      <label>Описание<textarea maxLength={1000} minLength={10} onChange={(event) => setDescription(event.target.value)} required rows={6} value={description} /></label>
      <p className="panel-muted">Текст может изменять только автор публикации.</p>
    </> : <>
      <div className="select-field"><span>Тип{requireType ? " · обязательно" : ""}</span><AppSelect ariaLabel="Тип публикации" value={type}
        onChange={setType} options={[{ value: "", label: requireType ? "Выберите тип" : "Без типа" },
          ...catalog.types.map((item) => ({ value: item.key, label: item.name }))]} /></div>
      <fieldset className="tag-fieldset"><legend>{requireTag ? "Теги · от одного до пяти" : "Теги · до пяти"}</legend><div className="tag-options">
        {catalog.tags.length ? catalog.tags.map((item) => <label className="tag-option" key={item.key}>
          <input checked={tags.includes(item.key)} disabled={!tags.includes(item.key) && tags.length >= 5}
            onChange={(event) => setTags((current) => event.target.checked ? [...current, item.key] : current.filter((key) => key !== item.key))} type="checkbox" />{item.name}
        </label>) : <span className="panel-muted">Тегов пока нет</span>}
      </div></fieldset>
      <p className="panel-muted">Модератор меняет классификацию, но не содержание публикации.</p>
    </>}
    {formError && <p className="post-form-feedback field-error" role="alert">{formError}</p>}
    <div className="form-actions"><button className="secondary-button" onClick={onCancel} type="button">Отмена</button>
      <button className="primary-button" disabled={busy} type="submit">{busy ? "Сохраняем…" : "Сохранить"}</button></div>
  </form>;
}
