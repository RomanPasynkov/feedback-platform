import { type FormEvent, useState } from "react";
import { confirmPasswordReset, login, register, requestPasswordReset } from "../api";
import type { User } from "../types";

interface AuthFormProps {
  onSuccess: (user: User) => void;
  onCancel: () => void;
  initialResetToken?: string;
}

type Mode = "login" | "register" | "reset-request" | "reset-confirm";

export function AuthForm({ onSuccess, onCancel, initialResetToken }: AuthFormProps) {
  const [mode, setMode] = useState<Mode>(initialResetToken ? "reset-confirm" : "login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState(initialResetToken ?? "");
  const [resetUrl, setResetUrl] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true); setError(undefined); setMessage(undefined);
    try {
      if (mode === "reset-request") {
        const response = await requestPasswordReset(email);
        setMessage(response.message);
        setResetUrl(response.resetUrl);
      } else if (mode === "reset-confirm") {
        await confirmPasswordReset(resetToken, password);
        setPassword(""); setResetToken(""); setMode("login");
        window.history.replaceState({}, "", window.location.pathname);
        setMessage("Пароль изменён. Теперь войдите с новым паролем.");
      } else {
        const user = mode === "login" ? await login(email, password)
          : await register({ email, displayName, password });
        onSuccess(user);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось выполнить действие");
    } finally { setBusy(false); }
  }

  const titles: Record<Mode, string> = {
    login: "Вход", register: "Регистрация", "reset-request": "Восстановить пароль", "reset-confirm": "Новый пароль",
  };

  return <form className="create-form auth-form" onSubmit={(event) => void submit(event)}>
    <div className="form-heading"><div><p className="eyebrow">Аккаунт Feedback</p><h2 id="auth-title">{titles[mode]}</h2></div></div>
    {error && <div className="message error-message" role="alert">{error}</div>}
    {message && <div className="message success-message" role="status">{message}</div>}
    {mode === "register" && <label>Имя<input autoComplete="name" minLength={2} maxLength={60}
      onChange={(event) => setDisplayName(event.target.value)} required value={displayName} /></label>}
    {mode !== "reset-confirm" && <label>Email<input autoComplete="email" onChange={(event) => setEmail(event.target.value)}
      required type="email" value={email} /></label>}
    {mode === "reset-confirm" && <label>Код восстановления<input onChange={(event) => setResetToken(event.target.value)}
      required value={resetToken} /></label>}
    {mode !== "reset-request" && <label>{mode === "reset-confirm" ? "Новый пароль" : "Пароль"}<input
      autoComplete={mode === "login" ? "current-password" : "new-password"}
      minLength={mode === "login" ? undefined : 8} onChange={(event) => setPassword(event.target.value)}
      required type="password" value={password} /></label>}
    {resetUrl && <p className="panel-muted">Локальная версия без почты: <a className="context-link" href={resetUrl}>открыть ссылку восстановления</a></p>}
    <div className="form-actions"><button className="secondary-button" onClick={onCancel} type="button">Отмена</button>
      <button className="primary-button" disabled={busy} type="submit">{busy ? "Подождите…" :
        mode === "login" ? "Войти" : mode === "register" ? "Создать аккаунт" :
        mode === "reset-request" ? "Получить ссылку" : "Сменить пароль"}</button></div>
    <button className="auth-switch" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(undefined); setMessage(undefined); }} type="button">
      {mode === "login" ? "Нет аккаунта? Зарегистрироваться" : "Вернуться ко входу"}
    </button>
    {mode === "login" && <button className="auth-switch" onClick={() => { setMode("reset-request"); setError(undefined); setMessage(undefined); }} type="button">Забыли пароль?</button>}
  </form>;
}
