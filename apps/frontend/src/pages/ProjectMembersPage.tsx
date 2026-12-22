import { Avatar } from "../components/Avatar";
import { MemberRolePicker } from "../components/MemberRolePicker";
import { ProjectRolesEditor } from "../components/ProjectRolesEditor";
import type { PermissionKey, Project, ProjectMember, ProjectRole, RoleInput, User } from "../types";

interface ProjectMembersPageProps {
  project: Project;
  user: User | null;
  members: ProjectMember[];
  roles: ProjectRole[];
  permissions: PermissionKey[];
  onJoin: (id: string) => Promise<void>;
  onMemberRoles: (memberId: string, roleIds: string[]) => Promise<void>;
  onCreateRole: (input: RoleInput) => Promise<void>;
  onUpdateRole: (id: string, input: RoleInput) => Promise<void>;
  onDeleteRole: (id: string) => Promise<void>;
  onReorderRoles: (ids: string[]) => Promise<void>;
}

export function ProjectMembersPage({ project, user, members, roles, permissions, onJoin, onMemberRoles, onCreateRole, onUpdateRole, onDeleteRole, onReorderRoles }: ProjectMembersPageProps) {
  const ownRoleIds = members.find((member) => member.id === user?.id)?.roleIds ?? [];
  const ownRoles = roles.filter((role) => ownRoleIds.includes(role.id));
  const maxRolePosition = project.isOwner ? Infinity : Math.max(-1, ...ownRoles.filter((role) => role.permissions.includes("project.roles.manage")).map((role) => role.position));
  const maxAssignPosition = project.isOwner ? Infinity : Math.max(-1, ...ownRoles.map((role) => role.position));
  return <>
    <section className="page-heading"><div><p className="eyebrow">{project.name}</p><h1>Участники</h1><p>При публикации поста вы автоматически становитесь участником проекта.</p></div>
      {!project.isMember && <button className="primary-button" onClick={() => void onJoin(project.id)} type="button">Присоединиться</button>}
    </section>
    <div className="project-column project-wide-column">
      <div className="simple-panel wide-list"><div className="panel-heading"><h2>Сообщество</h2><span>{members.length}</span></div>
        {members.length ? members.map((member) => <div className="member-row" key={member.id}>
          <Avatar id={member.avatarId} kind="users" name={member.displayName} /><strong>{member.displayName}{member.id === user?.id ? " · вы" : ""}</strong>
          <MemberRolePicker member={member} roles={roles} canAssign={permissions.includes("project.roles.assign")} maxPosition={maxAssignPosition} onSave={onMemberRoles} />
        </div>) : <p className="panel-muted">Участников пока нет.</p>}
      </div>
      <ProjectRolesEditor roles={roles} canManage={permissions.includes("project.roles.manage")} maxPosition={maxRolePosition}
        ownRoleIds={ownRoleIds} grantablePermissions={permissions} onCreate={onCreateRole} onUpdate={onUpdateRole} onDelete={onDeleteRole} onReorder={onReorderRoles} />
    </div>
  </>;
}
