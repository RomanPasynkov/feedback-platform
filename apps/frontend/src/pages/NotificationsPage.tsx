import { LoginPrompt } from "../components/LoginPrompt";
import type { Notification, User } from "../types";

interface NotificationsPageProps {
  user: User | null;
  notifications: Notification[];
  onLogin: () => void;
  onRead: (id: string) => Promise<void>;
}

export function NotificationsPage({ user, notifications, onLogin, onRead }: NotificationsPageProps) {
  return <>
    <section className="page-heading"><div><p className="eyebrow">Личное</p><h1>Уведомления</h1><p>Здесь появятся изменения статусов ваших публикаций.</p></div></section>
    {!user ? <LoginPrompt onLogin={onLogin} /> : notifications.length ? <div className="simple-panel">{notifications.map((item) =>
      <div className={item.readAt ? "notification-row" : "notification-row unread"} key={item.id}>
        <div><strong>{item.text}</strong><small>{new Date(item.createdAt).toLocaleString("ru-RU")}</small></div>
        {item.readAt ? <span className="subtle-badge">Прочитано</span> : <button className="secondary-button" onClick={() => void onRead(item.id)} type="button">Прочитано</button>}
      </div>)}</div> : <div className="empty-state">Пока уведомлений нет.</div>}
  </>;
}
