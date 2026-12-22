import { type ReactNode, useRef, useState } from "react";
import type { AvatarKind } from "../types";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";

interface AvatarEditorProps {
  kind: AvatarKind;
  name: string;
  id: string | null;
  onChange: (file: File | null) => Promise<void>;
  children: ReactNode;
}

const MAX_FILE_BYTES = 2 * 1024 * 1024;

export function AvatarEditor({ kind, name, id, onChange, children }: AvatarEditorProps) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const subject = kind === "projects" ? "проекта" : "профиля";
  const uploadLabel = `${id ? "Заменить" : "Загрузить"} аватар ${subject}`;

  async function save(file: File | null): Promise<void> {
    setError("");
    setMessage("");
    if (file && file.size > MAX_FILE_BYTES) {
      setError("Изображение должно быть не больше 2 МБ");
      return;
    }
    setBusy(true);
    try {
      await onChange(file);
      setMessage(file ? "Аватар сохранён" : "Аватар удалён");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось сохранить аватар");
    } finally {
      setBusy(false);
    }
  }

  return <div className="avatar-field">
    <div className="avatar-tools">
      <button aria-label={uploadLabel} className="avatar-upload" disabled={busy} ref={upload}
        title={uploadLabel} type="button" onClick={() => input.current?.click()}>
        <Avatar className="avatar-preview" id={id} kind={kind} name={name} />
        <span className="avatar-camera"><Icon name="camera" size={14} /></span>
      </button>
      <input accept="image/jpeg,image/png,image/webp" hidden ref={input} type="file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void save(file);
        }} />
      {id && <button className="avatar-remove" aria-label={`Удалить аватар ${subject}`} disabled={busy}
        type="button" onClick={() => { upload.current?.focus(); void save(null); }}>Удалить</button>}
    </div>
    {children}
    {busy && <p className="avatar-feedback panel-muted" role="status">Сохраняем аватар…</p>}
    {message && <p className="avatar-feedback field-success" role="status">{message}</p>}
    {error && <p className="avatar-feedback field-error" role="alert">{error}</p>}
  </div>;
}
