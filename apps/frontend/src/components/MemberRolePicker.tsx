import { useState } from "react";
import type { ProjectMember, ProjectRole } from "../types";

export function MemberRolePicker({ member, roles, canAssign, maxPosition, onSave }: {
  member: ProjectMember; roles: ProjectRole[]; canAssign: boolean; maxPosition: number;
  onSave: (memberId: string, roleIds: string[]) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string[]>(member.roleIds);
  const [busy, setBusy] = useState(false);
  const options = roles.filter((role) => role.position < maxPosition);
  const editable = canAssign && !member.isOwner;

  async function save(): Promise<void> {
    setBusy(true);
    try { await onSave(member.id, selected); setEditing(false); }
    catch { /* Parent shows the API error. */ }
    finally { setBusy(false); }
  }

  return <div className="member-role-area">
    <div className="member-badges">{member.isOwner ? <span className="subtle-badge">Владелец</span> : member.roleIds.length ?
      member.roleIds.map((id) => {
        const role = roles.find((item) => item.id === id);
        return role ? <span className="subtle-badge" key={id} style={{ color: role.color }}>{role.name}</span> : null;
      }) : <span className="subtle-badge">Участник</span>}
    </div>
    {editable && <button className="small-button" onClick={() => { setSelected(member.roleIds); setEditing((value) => !value); }} type="button">Роли</button>}
    {editing && <div className="role-picker">
      {options.length ? options.map((role) => <label className="checkbox-line" key={role.id}>
        <input checked={selected.includes(role.id)} onChange={(event) => setSelected((current) =>
          event.target.checked ? [...current, role.id] : current.filter((id) => id !== role.id))} type="checkbox" />{role.name}
      </label>) : <p className="panel-muted">Сначала создайте роль.</p>}
      <div className="form-actions"><button className="secondary-button" onClick={() => setEditing(false)} type="button">Отмена</button>
        <button className="primary-button" disabled={busy} onClick={() => void save()} type="button">Сохранить</button></div>
    </div>}
  </div>;
}
