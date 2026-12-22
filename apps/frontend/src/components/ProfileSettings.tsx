import { type FormEvent, useState } from "react";
import { changeAccountPassword, updateAccountProfile } from "../api";
import type { User } from "../types";
import { AvatarEditor } from "./AvatarEditor";

interface ProfileSettingsProps {
  user: User;
  onUpdated: (user: User) => void;
  onAvatarChange: (file: File | null) => Promise<void>;
}

export function ProfileSettings({ user, onUpdated, onAvatarChange }: ProfileSettingsProps) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [email, setEmail] = useState(user.email);
  const [emailPassword, setEmailPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const emailChanged = email.trim().toLowerCase() !== user.email;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileBusy(true);
    setProfileError("");
    setProfileMessage("");
    try {
      const updated = await updateAccountProfile(displayName.trim(), email.trim(), emailChanged ? emailPassword : undefined);
      onUpdated(updated);
      setDisplayName(updated.displayName);
      setEmail(updated.email);
      setEmailPassword("");
      setProfileMessage("Данные сохранены.");
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Не удалось сохранить данные");
    } finally { setProfileBusy(false); }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    setPasswordMessage("");
    if (newPassword !== confirmPassword) { setPasswordError("Новые пароли не совпадают"); return; }
    setPasswordBusy(true);
    try {
      await changeAccountPassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Пароль изменён.");
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : "Не удалось изменить пароль");
    } finally { setPasswordBusy(false); }
  }

  return <div className="account-settings">
    <form className="simple-panel account-card project-editor" onSubmit={(event) => void saveProfile(event)}>
      <div><h2>Данные аккаунта</h2><p className="panel-muted">Имя видно участникам. Email нужен для входа.</p></div>
      <AvatarEditor id={user.avatarId} kind="users" name={displayName} onChange={onAvatarChange}>
        <label>Имя<input autoComplete="name" maxLength={60} minLength={2} onChange={(event) => setDisplayName(event.target.value)} required value={displayName} /></label>
      </AvatarEditor>
      <label>Email<input autoComplete="email" maxLength={254} onChange={(event) => setEmail(event.target.value)} required type="email" value={email} /></label>
      {emailChanged && <label>Текущий пароль для смены email<input autoComplete="current-password" onChange={(event) => setEmailPassword(event.target.value)} required type="password" value={emailPassword} /></label>}
      {profileError && <p className="field-error" role="alert">{profileError}</p>}
      <div className="account-action-row">
        <button className="primary-button" disabled={profileBusy} type="submit">{profileBusy ? "Сохраняем…" : "Сохранить данные"}</button>
        {profileMessage && <p className="field-success" role="status">{profileMessage}</p>}
      </div>
    </form>
    <form className="simple-panel account-card project-editor" onSubmit={(event) => void savePassword(event)}>
      <div><h2>Смена пароля</h2><p className="panel-muted">Текущий сеанс сохранится, остальные завершатся.</p></div>
      <label>Текущий пароль<input autoComplete="current-password" onChange={(event) => setCurrentPassword(event.target.value)} required type="password" value={currentPassword} /></label>
      <div className="password-fields-row">
        <label>Новый пароль<input autoComplete="new-password" maxLength={128} minLength={8} onChange={(event) => setNewPassword(event.target.value)} required type="password" value={newPassword} /></label>
        <label>Повторите новый пароль<input autoComplete="new-password" maxLength={128} minLength={8} onChange={(event) => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} /></label>
      </div>
      {passwordError && <p className="field-error" role="alert">{passwordError}</p>}
      <div className="account-action-row">
        <button className="primary-button" disabled={passwordBusy} type="submit">{passwordBusy ? "Сохраняем…" : "Изменить пароль"}</button>
        {passwordMessage && <p className="field-success" role="status">{passwordMessage}</p>}
      </div>
    </form>
  </div>;
}
