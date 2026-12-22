import { Injectable } from "@nestjs/common";
import { Database, type DbQuery } from "../database/database.module";

interface ProjectRow {
  id: string;
  name: string;
  description: string;
  avatar_id: string | null;
  owner_id: string | null;
  member_count: number;
  is_member: boolean;
  top_role_name: string | null;
  top_role_color: string | null;
  require_post_type: boolean;
  require_post_tag: boolean;
  created_at: Date;
}

export interface ProjectView {
  id: string;
  name: string;
  description: string;
  avatarId: string | null;
  ownerId: string | null;
  memberCount: number;
  isMember: boolean;
  isOwner: boolean;
  topRole: { name: string; color: string } | null;
  requirePostType: boolean;
  requirePostTag: boolean;
  createdAt: string;
}

export interface ProjectMember {
  id: string;
  displayName: string;
  avatarId: string | null;
  joinedAt: string;
  isOwner: boolean;
  roleIds: string[];
}

@Injectable()
export class ProjectsRepository {
  constructor(private readonly database: Database) {}

  async list(userId: string | null): Promise<ProjectView[]> {
    const result = await this.database.query<ProjectRow>(`
      SELECT p.*, a.id AS avatar_id, (SELECT count(*)::int FROM project_members pm WHERE pm.project_id = p.id) AS member_count,
             EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = $1) AS is_member,
             top_role.name AS top_role_name, top_role.color AS top_role_color
      FROM projects p
      LEFT JOIN project_avatars a ON a.project_id = p.id
      LEFT JOIN LATERAL (
        SELECT r.name, r.color FROM project_member_roles mr
        JOIN project_roles r ON r.id = mr.role_id AND r.project_id = p.id
        WHERE mr.project_id = p.id AND mr.user_id = $1
        ORDER BY r.position DESC, r.created_at ASC, r.id ASC LIMIT 1
      ) top_role ON true
      ORDER BY p.created_at DESC`, [userId]);
    return result.rows.map((row) => toView(row, userId));
  }

  async findById(id: string, userId: string | null): Promise<ProjectView | undefined> {
    const result = await this.database.query<ProjectRow>(`
      SELECT p.*, a.id AS avatar_id, (SELECT count(*)::int FROM project_members pm WHERE pm.project_id = p.id) AS member_count,
             EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = $2) AS is_member,
             top_role.name AS top_role_name, top_role.color AS top_role_color
      FROM projects p
      LEFT JOIN project_avatars a ON a.project_id = p.id
      LEFT JOIN LATERAL (
        SELECT r.name, r.color FROM project_member_roles mr
        JOIN project_roles r ON r.id = mr.role_id AND r.project_id = p.id
        WHERE mr.project_id = p.id AND mr.user_id = $2
        ORDER BY r.position DESC, r.created_at ASC, r.id ASC LIMIT 1
      ) top_role ON true
      WHERE p.id = $1`, [id, userId]);
    return result.rows[0] ? toView(result.rows[0], userId) : undefined;
  }

  async create(id: string, name: string, description: string, ownerId: string): Promise<ProjectView> {
    await this.database.query(
      "INSERT INTO projects(id, name, description, owner_id) VALUES ($1, $2, $3, $4)",
      [id, name, description, ownerId],
    );
    await this.join(id, ownerId);
    return (await this.findById(id, ownerId))!;
  }

  async join(projectId: string, userId: string, query: DbQuery = this.database.query.bind(this.database)): Promise<void> {
    await query(
      "INSERT INTO project_members(project_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [projectId, userId],
    );
  }

  async update(id: string, name: string, description: string): Promise<void> {
    await this.database.query("UPDATE projects SET name = $2, description = $3 WHERE id = $1", [id, name, description]);
  }

  async members(projectId: string): Promise<ProjectMember[]> {
    const result = await this.database.query<{ id: string; display_name: string; avatar_id: string | null; joined_at: Date; is_owner: boolean; role_ids: string[] }>(`
      SELECT u.id, u.display_name, a.id AS avatar_id, pm.joined_at, (p.owner_id = u.id) AS is_owner,
        COALESCE((SELECT array_agg(mr.role_id::text) FROM project_member_roles mr
          WHERE mr.project_id = pm.project_id AND mr.user_id = pm.user_id), '{}') AS role_ids
      FROM project_members pm JOIN users u ON u.id = pm.user_id JOIN projects p ON p.id = pm.project_id
      LEFT JOIN user_avatars a ON a.user_id = u.id
      WHERE pm.project_id = $1 ORDER BY is_owner DESC, pm.joined_at ASC`, [projectId]);
    return result.rows.map((row) => ({
      id: row.id, displayName: row.display_name, avatarId: row.avatar_id, joinedAt: row.joined_at.toISOString(), isOwner: row.is_owner,
      roleIds: row.role_ids,
    }));
  }
}

function toView(row: ProjectRow, userId: string | null): ProjectView {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    avatarId: row.avatar_id,
    ownerId: row.owner_id,
    memberCount: row.member_count,
    isMember: row.is_member,
    isOwner: !!userId && row.owner_id === userId,
    topRole: row.top_role_name && row.top_role_color ? { name: row.top_role_name, color: row.top_role_color } : null,
    requirePostType: row.require_post_type,
    requirePostTag: row.require_post_tag,
    createdAt: row.created_at.toISOString(),
  };
}
