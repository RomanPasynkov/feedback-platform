import { type FormEvent, useState } from "react";
import type { ProjectInput } from "../types";
import { AvatarEditor } from "./AvatarEditor";

interface ProjectEditorProps {
  initial: ProjectInput;
  busy: boolean;
  submitLabel: string;
  onSubmit: (input: ProjectInput) => Promise<void>;
  avatar?: { id: string | null; onChange: (file: File | null) => Promise<void> };
}

export function ProjectEditor({ initial, busy, submitLabel, onSubmit, avatar }: ProjectEditorProps) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void onSubmit({ name, description });
  }
  const nameField = <label>Название<input maxLength={100} minLength={3} onChange={(event) => setName(event.target.value)} required value={name} /></label>;

  return <form className="project-editor" onSubmit={submit}>
    {avatar ? <AvatarEditor kind="projects" id={avatar.id} name={name} onChange={avatar.onChange}>{nameField}</AvatarEditor> : nameField}
    <label>Описание<textarea maxLength={1000} onChange={(event) => setDescription(event.target.value)} rows={5} value={description} /></label>
    <button className="primary-button" disabled={busy} type="submit">{busy ? "Сохраняем…" : submitLabel}</button>
  </form>;
}
