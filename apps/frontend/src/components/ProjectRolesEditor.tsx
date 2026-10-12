import { type FormEvent, type PointerEvent, useRef, useState } from "react";
import { Icon } from "./Icon";
import { permissionLabels, type PermissionKey, type ProjectRole, type RoleInput } from "../types";

interface Props {
  roles: ProjectRole[];
  canManage: boolean;
  maxPosition: number;
  ownRoleIds: string[];
  grantablePermissions: PermissionKey[];
  onCreate: (input: RoleInput) => Promise<void>;
  onUpdate: (roleId: string, input: RoleInput) => Promise<void>;
  onDelete: (roleId: string) => Promise<void>;
  onReorder: (roleIds: string[]) => Promise<void>;
}

export function ProjectRolesEditor({ roles, canManage, maxPosition, ownRoleIds, grantablePermissions,
  onCreate, onUpdate, onDelete, onReorder }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#9B87FF");
  const [permissions, setPermissions] = useState<PermissionKey[]>([]);
  const [busy, setBusy] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const dragSource = useRef<string | null>(null);
  const dragTarget = useRef<string | null>(null);
  const canCreate = canManage && maxPosition > 0;

  function movable(role: ProjectRole): boolean {
    return canManage && role.position < maxPosition && !ownRoleIds.includes(role.id) &&
      role.permissions.every((permission) => grantablePermissions.includes(permission));
  }

  function start(role?: ProjectRole): void {
    setEditing(role?.id ?? "new");
    setName(role?.name ?? "");
    setColor(role?.color ?? "#9B87FF");
    setPermissions(role?.permissions ?? []);
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const input = { name, color, permissions };
      if (editing === "new") await onCreate(input);
      else await onUpdate(editing, input);
      setEditing(null);
    } catch { /* Parent shows the API error. */ }
    finally { setBusy(false); }
  }

  async function move(sourceId: string, targetId: string): Promise<void> {
    const source = roles.find((role) => role.id === sourceId);
    const target = roles.find((role) => role.id === targetId);
    if (!source || !target || sourceId === targetId || !movable(source) || !movable(target) || busy) return;
    const ids = roles.map((role) => role.id);
    const sourceIndex = ids.indexOf(sourceId);
    const targetIndex = ids.indexOf(targetId);
    ids.splice(sourceIndex, 1);
    ids.splice(targetIndex, 0, sourceId);
    if (roles.some((role, index) => !movable(role) && ids[index] !== role.id)) return;
    setBusy(true);
    try { await onReorder(ids); }
    catch { /* Parent shows the API error. */ }
    finally { setBusy(false); }
  }

  function beginDrag(event: PointerEvent<HTMLButtonElement>, role: ProjectRole): void {
    if (event.button !== 0 || !movable(role) || busy) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragSource.current = role.id;
    dragTarget.current = null;
    setDraggedId(role.id);
  }

  function trackDrag(event: PointerEvent<HTMLButtonElement>): void {
    if (!dragSource.current) return;
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const targetId = element?.closest<HTMLElement>("[data-role-id]")?.dataset.roleId;
    const target = roles.find((role) => role.id === targetId);
    dragTarget.current = target && movable(target) ? target.id : null;
    setOverId(dragTarget.current);
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>): void {
    if (!dragSource.current) return;
    const sourceId = dragSource.current;
    const targetId = dragTarget.current;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    dragSource.current = null;
    dragTarget.current = null;
    setDraggedId(null);
    setOverId(null);
    if (targetId) void move(sourceId, targetId);
  }

  function cancelDrag(): void {
    dragSource.current = null;
    dragTarget.current = null;
    setDraggedId(null);
    setOverId(null);
  }

  return <section className="simple-panel management-panel wide-list">
    <div className="panel-heading"><h2>Роли проекта</h2>{canCreate && <button className="small-button" onClick={() => start()} type="button">Создать роль</button>}</div>
    {roles.length ? <div className="management-list">{roles.map((role, index) => {
      const editable = movable(role);
      const canMoveUp = editable && index > 0 && movable(roles[index - 1]);
      const canMoveDown = editable && index < roles.length - 1 && movable(roles[index + 1]);
      return <div className={`management-item role-item${overId === role.id ? " role-drop-target" : ""}${draggedId === role.id ? " role-dragging" : ""}`}
        data-role-id={role.id} key={role.id}>
        {editable && <button aria-label={`Перетащить роль «${role.name}»`} className="role-grip" disabled={busy}
          onPointerDown={(event) => beginDrag(event, role)} onPointerMove={trackDrag} onPointerUp={endDrag}
          onPointerCancel={cancelDrag} title="Перетащить роль" type="button"><Icon name="grip" size={16} /></button>}
        <span className="color-dot" style={{ backgroundColor: role.color }} />
        <div className="role-copy"><strong>{role.name}</strong><small>{role.permissions.map((key) => permissionLabels[key]).join(", ") || "Без дополнительных прав"}</small></div>
        {editable && <div className="management-actions role-actions">
          <span className="role-order-buttons">
            <button aria-label={`Поднять роль «${role.name}»`} disabled={busy || !canMoveUp}
              onClick={() => void move(role.id, roles[index - 1].id)} title="Поднять" type="button"><Icon name="chevron-up" size={16} /></button>
            <button aria-label={`Опустить роль «${role.name}»`} disabled={busy || !canMoveDown}
              onClick={() => void move(role.id, roles[index + 1].id)} title="Опустить" type="button"><Icon name="chevron-down" size={16} /></button>
          </span>
          <button disabled={busy} onClick={() => start(role)} type="button">Изменить</button>
          <button className="danger-link" disabled={busy} onClick={() => {
            if (window.confirm(`Удалить роль «${role.name}»? Назначения этой роли участникам тоже удалятся.`)) void onDelete(role.id).catch(() => {});
          }} type="button">Удалить</button>
        </div>}
      </div>;
    })}</div> : <p className="panel-muted">Ролей пока нет — все, кроме владельца, просто участники.</p>}
    {canManage && !canCreate && <p className="panel-muted">Недостаточно прав для создания роли ниже вашего уровня.</p>}
    {editing && <form className="inline-editor" onSubmit={(event) => void submit(event)}>
      <div className="form-row"><label>Название<input maxLength={60} minLength={2} onChange={(event) => setName(event.target.value)} required value={name} /></label>
        <div className="color-field"><span>Цвет</span><input aria-label="Цвет роли" onChange={(event) => setColor(event.target.value)} type="color" value={color} /></div></div>
      <fieldset className="permission-fieldset"><legend>Права роли</legend>{grantablePermissions.map((key) =>
        <label className="checkbox-line" key={key}><input checked={permissions.includes(key)} onChange={(event) => setPermissions((current) =>
          event.target.checked ? [...current, key] : current.filter((permission) => permission !== key))} type="checkbox" />{permissionLabels[key]}</label>)}</fieldset>
      <div className="form-actions"><button className="secondary-button" onClick={() => setEditing(null)} type="button">Отмена</button>
        <button className="primary-button" disabled={busy} type="submit">{busy ? "Сохраняем…" : "Сохранить роль"}</button></div>
    </form>}
  </section>;
}
