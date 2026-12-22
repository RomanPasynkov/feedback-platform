import { type FormEvent, useState } from "react";

import type { CreatePostInput, ProjectCatalog } from "../types";
import { AppSelect } from "./AppSelect";

interface CreatePostFormProps {
  submitting: boolean;
  catalog: ProjectCatalog;
  requireType: boolean;
  requireTag: boolean;
  onSubmit: (input: CreatePostInput) => Promise<void>;
  onCancel?: () => void;
}

export function CreatePostForm({ submitting, catalog, requireType, requireTag, onSubmit, onCancel }: CreatePostFormProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [formError, setFormError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (requireType && !type) { setFormError("Выберите тип обращения."); return; }
    if (requireTag && tags.length === 0) { setFormError("Выберите хотя бы один тег."); return; }
    setFormError("");
    try {
      await onSubmit({ title, description, type: type || null, tags });
      setTitle("");
      setDescription("");
      setType("");
      setTags([]);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Не удалось опубликовать пост.");
    }
  }

  return (
    <form className="create-form" onSubmit={handleSubmit}>
      <div className="form-heading">
        <div>
          <p className="eyebrow">Новая публикация</p>
          <h2 id="create-post-title">Поделитесь идеей</h2>
        </div>
      </div>

      <label>
        Заголовок
        <input
          minLength={3}
          maxLength={120}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Коротко опишите предложение"
          required
          value={title}
        />
      </label>

      <label>
        Описание
        <textarea
          minLength={10}
          maxLength={1000}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Зачем это нужно и какую проблему решает?"
          required
          rows={5}
          value={description}
        />
      </label>

      <div className="form-row">
        <div className="select-field">
          <span>Тип{requireType ? " · обязательно" : ""}</span>
          <AppSelect ariaLabel="Тип публикации" value={type}
            onChange={setType} options={[{ value: "", label: requireType ? "Выберите тип" : "Без типа" },
              ...catalog.types.map((item) => ({ value: item.key, label: item.name }))]} />
        </div>
        <fieldset className="tag-fieldset"><legend>{requireTag ? "Теги · от одного до пяти" : "Теги · до пяти"}</legend><div className="tag-options">
          {catalog.tags.length ? catalog.tags.map((item) => <label key={item.key} className="tag-option">
            <input type="checkbox" checked={tags.includes(item.key)} disabled={!tags.includes(item.key) && tags.length >= 5}
              onChange={(event) => setTags((current) => event.target.checked ? [...current, item.key] : current.filter((key) => key !== item.key))} />
            {item.name}
          </label>) : <span className="panel-muted">Тегов пока нет</span>}
        </div></fieldset>
      </div>

      {formError && <p className="post-form-feedback field-error" role="alert">{formError}</p>}

      <div className="form-actions">
        {onCancel && <button className="secondary-button" onClick={onCancel} type="button">Отмена</button>}
        <button className="primary-button" disabled={submitting} type="submit">{submitting ? "Публикуем…" : "Опубликовать"}</button>
      </div>
    </form>
  );
}
