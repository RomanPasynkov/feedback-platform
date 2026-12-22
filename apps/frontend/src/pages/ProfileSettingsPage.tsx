import { LoginPrompt } from "../components/LoginPrompt";
import { ProfileSettings } from "../components/ProfileSettings";
import type { User } from "../types";

interface ProfileSettingsPageProps {
  user: User | null;
  onLogin: () => void;
  onUpdated: (user: User) => void;
  onAvatarChange: (file: File | null) => Promise<void>;
}

export function ProfileSettingsPage({ user, onLogin, onUpdated, onAvatarChange }: ProfileSettingsPageProps) {
  return <>
    <section className="page-heading"><div><p className="eyebrow">Аккаунт</p><h1>Настройки профиля</h1><p>Измените имя, email или пароль.</p></div></section>
    {user ? <ProfileSettings key={user.id} user={user} onUpdated={onUpdated} onAvatarChange={onAvatarChange} /> : <LoginPrompt onLogin={onLogin} />}
  </>;
}
