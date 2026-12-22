import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { Icon } from "./Icon";
import { Avatar } from "./Avatar";
import type { User } from "../types";

export function ProfileMenu({ user, onLogout }: { user: User; onLogout: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function closeOnOutside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return <div className="profile-menu" ref={root}>
    <button aria-expanded={open} aria-haspopup="menu" aria-label={`Профиль: ${user.displayName}`} className="profile-trigger" onClick={() => setOpen(!open)} type="button">
      <Avatar className="top-avatar" id={user.avatarId} kind="users" name={user.displayName} />
      <span className="profile-trigger-name">{user.displayName}</span>
      <Icon name="chevron-down" size={15} />
    </button>
    {open && <div aria-label="Меню профиля" className="profile-dropdown" role="menu">
      <div className="profile-dropdown-heading"><strong>{user.displayName}</strong><small>{user.email}</small></div>
      <NavLink onClick={() => setOpen(false)} role="menuitem" to="/my/projects"><Icon name="folder" size={17} />Мои проекты</NavLink>
      <NavLink onClick={() => setOpen(false)} role="menuitem" to="/my/posts"><Icon name="bookmark" size={17} />Мои публикации</NavLink>
      <NavLink onClick={() => setOpen(false)} role="menuitem" to="/notifications"><Icon name="bell" size={17} />Уведомления</NavLink>
      <NavLink onClick={() => setOpen(false)} role="menuitem" to="/profile/settings"><Icon name="settings" size={17} />Настройки профиля</NavLink>
      <div className="profile-dropdown-divider" />
      <button onClick={() => { setOpen(false); void onLogout(); }} role="menuitem" type="button"><Icon name="logout" size={17} />Выйти</button>
    </div>}
  </div>;
}
