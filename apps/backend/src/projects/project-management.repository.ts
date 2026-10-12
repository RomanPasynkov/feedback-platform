import { ConflictException, Injectable } from "@nestjs/common";
import { Database } from "../database/database.module";
import type { PermissionKey } from "./dto/management.dto";

export type CatalogKind = "types" | "statuses" | "tags";
const catalogTables: Record<CatalogKind, string> = {
  types: "project_types", statuses: "project_statuses", tags: "project_tags",
};

export interface ProjectRole {
  id: string;
  projectId: string;
  name: string;
  color: string;
  position: number;
  permissions: PermissionKey[];
}

export type NewProjectRole = Omit<ProjectRole, "position">;

export interface CatalogItem {
  key: string;
  name: string;
  color: string;
  position: number;
  isInitial: boolean;
}

export interface ProjectCatalog {
  types: CatalogItem[];
  statuses: CatalogItem[];
  tags: CatalogItem[];
}

export interface PostRequirements {
  requirePostType: boolean;
  requirePostTag: boolean;
}

interface RoleRow {
  id: string; project_id: string; name: string; color: string; position: number; permissions: PermissionKey[];
}
interface CatalogRow {
  key: string; name: string; color: string; position: number; is_initial: boolean;
}

@Injectable()
export class ProjectManagementRepository {
  constructor(private readonly database: Database) {}

  async ownerId(projectId: string): Promise<string | null | undefined> {
    const result = await this.database.query<{ owner_id: string | null }>("SELECT owner_id FROM projects WHERE id = $1", [projectId]);
    return result.rows[0]?.owner_id;
  }

  async permissions(projectId: string, userId: string): Promise<PermissionKey[]> {
    const result = await this.database.query<{ permission_key: PermissionKey }>(`
      SELECT DISTINCT rp.permission_key
      FROM project_member_roles mr
      JOIN project_role_permissions rp ON rp.role_id = mr.role_id
      WHERE mr.project_id = $1 AND mr.user_id = $2`, [projectId, userId]);
    return result.rows.map((row) => row.permission_key);
  }

  async managingRank(projectId: string, userId: string, permission: "project.roles.manage" | "project.roles.assign"): Promise<number> {
    const result = await this.database.query<{ rank: number | null }>(`
      SELECT max(r.position) AS rank FROM project_member_roles mr
      JOIN project_roles r ON r.id = mr.role_id
      JOIN project_role_permissions rp ON rp.role_id = r.id
      WHERE mr.project_id = $1 AND mr.user_id = $2 AND rp.permission_key = $3`, [projectId, userId, permission]);
    return result.rows[0]?.rank ?? -1;
  }

  async roles(projectId: string): Promise<ProjectRole[]> {
    const result = await this.database.query<RoleRow>(`
      SELECT r.*, COALESCE((SELECT array_agg(rp.permission_key ORDER BY rp.permission_key)
        FROM project_role_permissions rp WHERE rp.role_id = r.id), '{}') AS permissions
      FROM project_roles r WHERE r.project_id = $1 ORDER BY r.position DESC, r.created_at ASC`, [projectId]);
    return result.rows.map(toRole);
  }

  async role(projectId: string, roleId: string): Promise<ProjectRole | undefined> {
    return (await this.roles(projectId)).find((role) => role.id === roleId);
  }

  async roleAssignedTo(projectId: string, roleId: string, userId: string): Promise<boolean> {
    const result = await this.database.query<{ assigned: boolean }>(`
      SELECT EXISTS (SELECT 1 FROM project_member_roles
        WHERE project_id = $1 AND role_id = $2 AND user_id = $3) AS assigned`, [projectId, roleId, userId]);
    return result.rows[0].assigned;
  }

  async createRole(role: NewProjectRole): Promise<void> {
    await this.database.transaction(async (query) => {
      await query("SELECT id FROM projects WHERE id=$1 FOR UPDATE", [role.projectId]);
      const total = await query<{ count: number }>("SELECT count(*)::int AS count FROM project_roles WHERE project_id=$1", [role.projectId]);
      if (total.rows[0].count >= 1000) throw new ConflictException("В проекте слишком много ролей");
      await query("UPDATE project_roles SET position=position+1 WHERE project_id=$1", [role.projectId]);
      await query("INSERT INTO project_roles(id, project_id, name, color, position) VALUES ($1,$2,$3,$4,1)",
        [role.id, role.projectId, role.name, role.color]);
      for (const permission of role.permissions) {
        await query("INSERT INTO project_role_permissions(role_id, permission_key) VALUES ($1,$2)", [role.id, permission]);
      }
    });
  }

  async updateRole(role: ProjectRole): Promise<void> {
    await this.database.transaction(async (query) => {
      await query("SELECT id FROM projects WHERE id=$1 FOR UPDATE", [role.projectId]);
      await query("UPDATE project_roles SET name=$3, color=$4 WHERE project_id=$1 AND id=$2",
        [role.projectId, role.id, role.name, role.color]);
      await query("DELETE FROM project_role_permissions WHERE role_id=$1", [role.id]);
      for (const permission of role.permissions) {
        await query("INSERT INTO project_role_permissions(role_id, permission_key) VALUES ($1,$2)", [role.id, permission]);
      }
    });
  }

  async deleteRole(projectId: string, roleId: string): Promise<void> {
    await this.database.transaction(async (query) => {
      await query("SELECT id FROM projects WHERE id=$1 FOR UPDATE", [projectId]);
      const role = await query<{ position: number }>("SELECT position FROM project_roles WHERE project_id=$1 AND id=$2", [projectId, roleId]);
      if (!role.rows[0]) throw new ConflictException("Список ролей изменился. Обновите страницу");
      await query("DELETE FROM project_roles WHERE project_id=$1 AND id=$2", [projectId, roleId]);
      await query("UPDATE project_roles SET position=position-1 WHERE project_id=$1 AND position>$2", [projectId, role.rows[0].position]);
    });
  }

  async reorderRoles(projectId: string, expectedIds: string[], roleIds: string[]): Promise<void> {
    await this.database.transaction(async (query) => {
      await query("SELECT id FROM projects WHERE id=$1 FOR UPDATE", [projectId]);
      const current = await query<{ id: string }>(
        "SELECT id FROM project_roles WHERE project_id=$1 ORDER BY position DESC", [projectId]);
      if (current.rows.map((role) => role.id).join(",") !== expectedIds.join(",")) {
        throw new ConflictException("Список ролей изменился. Обновите страницу");
      }
      for (let index = 0; index < roleIds.length; index += 1) {
        await query("UPDATE project_roles SET position=$3 WHERE project_id=$1 AND id=$2",
          [projectId, roleIds[index], roleIds.length - index]);
      }
    });
  }

  async memberExists(projectId: string, userId: string): Promise<boolean> {
    const result = await this.database.query<{ exists: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM project_members WHERE project_id=$1 AND user_id=$2) AS exists", [projectId, userId]);
    return result.rows[0].exists;
  }

  async memberRoleIds(projectId: string, userId: string): Promise<string[]> {
    const result = await this.database.query<{ role_id: string }>(
      "SELECT role_id FROM project_member_roles WHERE project_id=$1 AND user_id=$2", [projectId, userId]);
    return result.rows.map((row) => row.role_id);
  }

  async setMemberRoles(projectId: string, userId: string, roleIds: string[]): Promise<void> {
    await this.database.transaction(async (query) => {
      await query("DELETE FROM project_member_roles WHERE project_id=$1 AND user_id=$2", [projectId, userId]);
      for (const roleId of roleIds) {
        await query("INSERT INTO project_member_roles(project_id,user_id,role_id) VALUES ($1,$2,$3)",
          [projectId, userId, roleId]);
      }
    });
  }

  async catalog(projectId: string): Promise<ProjectCatalog> {
    const [types, statuses, tags] = await Promise.all([
      this.catalogItems(projectId, "types"), this.catalogItems(projectId, "statuses"), this.catalogItems(projectId, "tags"),
    ]);
    return { types, statuses, tags };
  }

  async postRequirements(projectId: string): Promise<PostRequirements> {
    const result = await this.database.query<{ require_post_type: boolean; require_post_tag: boolean }>(
      "SELECT require_post_type, require_post_tag FROM projects WHERE id=$1", [projectId]);
    const row = result.rows[0];
    return { requirePostType: row?.require_post_type ?? false, requirePostTag: row?.require_post_tag ?? false };
  }

  async updatePostRequirements(projectId: string, requirements: PostRequirements): Promise<PostRequirements> {
    return this.database.transaction(async (query) => {
      await query("SELECT id FROM projects WHERE id=$1 FOR UPDATE", [projectId]);
      if (requirements.requirePostType) {
        const types = await query<{ exists: boolean }>(
          "SELECT EXISTS(SELECT 1 FROM project_types WHERE project_id=$1) AS exists", [projectId]);
        if (!types.rows[0].exists) throw new ConflictException("Сначала добавьте хотя бы один тип обращения");
      }
      if (requirements.requirePostTag) {
        const tags = await query<{ exists: boolean }>(
          "SELECT EXISTS(SELECT 1 FROM project_tags WHERE project_id=$1) AS exists", [projectId]);
        if (!tags.rows[0].exists) throw new ConflictException("Сначала добавьте хотя бы один тег");
      }
      await query("UPDATE projects SET require_post_type=$2, require_post_tag=$3 WHERE id=$1",
        [projectId, requirements.requirePostType, requirements.requirePostTag]);
      return requirements;
    });
  }

  async catalogItems(projectId: string, kind: CatalogKind): Promise<CatalogItem[]> {
    const table = catalogTables[kind];
    const initial = kind === "statuses" ? "is_initial" : "false AS is_initial";
    const result = await this.database.query<CatalogRow>(
      `SELECT key, name, color, position, ${initial} FROM ${table} WHERE project_id=$1 ORDER BY position, name`, [projectId]);
    return result.rows.map(toCatalogItem);
  }

  async catalogItem(projectId: string, kind: CatalogKind, key: string): Promise<CatalogItem | undefined> {
    return (await this.catalogItems(projectId, kind)).find((item) => item.key === key);
  }

  async createCatalogItem(projectId: string, kind: CatalogKind, key: string, name: string, color: string, makeInitial: boolean): Promise<void> {
    const table = catalogTables[kind];
    await this.database.transaction(async (query) => {
      const positionResult = await query<{ next: number }>(
        `SELECT COALESCE(max(position), 0) + 1 AS next FROM ${table} WHERE project_id=$1`, [projectId]);
      if (kind === "statuses") {
        if (makeInitial) await query("UPDATE project_statuses SET is_initial=false WHERE project_id=$1", [projectId]);
        await query(`INSERT INTO ${table}(project_id,key,name,color,position,is_initial) VALUES ($1,$2,$3,$4,$5,$6)`,
          [projectId, key, name, color, positionResult.rows[0].next, makeInitial]);
      } else {
        await query(`INSERT INTO ${table}(project_id,key,name,color,position) VALUES ($1,$2,$3,$4,$5)`,
          [projectId, key, name, color, positionResult.rows[0].next]);
      }
    });
  }

  async updateCatalogItem(projectId: string, kind: CatalogKind, key: string, name: string, color: string, makeInitial: boolean): Promise<void> {
    const table = catalogTables[kind];
    await this.database.transaction(async (query) => {
      if (kind === "statuses") {
        if (makeInitial) await query("UPDATE project_statuses SET is_initial=false WHERE project_id=$1", [projectId]);
        await query(`UPDATE ${table} SET name=$3,color=$4,is_initial=$5 WHERE project_id=$1 AND key=$2`,
          [projectId, key, name, color, makeInitial]);
      } else {
        await query(`UPDATE ${table} SET name=$3,color=$4 WHERE project_id=$1 AND key=$2`, [projectId, key, name, color]);
      }
    });
  }

  async deleteCatalogItem(projectId: string, kind: CatalogKind, key: string): Promise<void> {
    await this.database.transaction(async (query) => {
      const project = await query<{ require_post_type: boolean; require_post_tag: boolean }>(
        "SELECT require_post_type, require_post_tag FROM projects WHERE id=$1 FOR UPDATE", [projectId]);
      if ((kind === "types" && project.rows[0].require_post_type) ||
          (kind === "tags" && project.rows[0].require_post_tag)) {
        const count = await query<{ count: number }>(
          `SELECT count(*)::int AS count FROM ${catalogTables[kind]} WHERE project_id=$1`, [projectId]);
        if (count.rows[0].count <= 1) {
          throw new ConflictException(kind === "types"
            ? "Нельзя удалить последний тип, пока выбор типа обязателен"
            : "Нельзя удалить последний тег, пока выбор тега обязателен");
        }
      }
      await query(`DELETE FROM ${catalogTables[kind]} WHERE project_id=$1 AND key=$2`, [projectId, key]);
    });
  }
}

function toRole(row: RoleRow): ProjectRole {
  return { id: row.id, projectId: row.project_id, name: row.name, color: row.color,
    position: row.position, permissions: row.permissions };
}

function toCatalogItem(row: CatalogRow): CatalogItem {
  return { key: row.key, name: row.name, color: row.color, position: row.position, isInitial: row.is_initial };
}
