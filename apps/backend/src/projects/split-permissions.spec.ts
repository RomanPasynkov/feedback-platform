import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database, DbQuery } from "../database/database.module";
import { PERMISSION_KEYS } from "./dto/management.dto";
import { ProjectManagementRepository } from "./project-management.repository";
import { ProjectManagementService } from "./project-management.service";

const projectId = "00000000-0000-4000-8000-000000000001";
const ownerId = "00000000-0000-4000-8000-000000000002";
const actorId = "00000000-0000-4000-8000-000000000003";
const targetId = "00000000-0000-4000-8000-000000000004";
const managerId = "00000000-0000-4000-8000-000000000005";
const assignerId = "00000000-0000-4000-8000-000000000006";
const managerRoleId = "00000000-0000-4000-8000-000000000007";
const assignRoleId = "00000000-0000-4000-8000-000000000008";
const statusRoleId = "00000000-0000-4000-8000-000000000009";
const deleteRoleId = "00000000-0000-4000-8000-00000000000a";

describe("split project permissions", () => {
  let db: PGlite;
  let repository: ProjectManagementRepository;
  let service: ProjectManagementService;

  beforeAll(async () => {
    db = await PGlite.create();
    await db.exec(`
      CREATE TABLE projects (id uuid PRIMARY KEY, owner_id uuid);
      CREATE TABLE project_members (project_id uuid NOT NULL, user_id uuid NOT NULL);
      CREATE TABLE project_roles (id uuid PRIMARY KEY, project_id uuid NOT NULL, name text NOT NULL,
        color text NOT NULL, position integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE project_role_permissions (role_id uuid NOT NULL, permission_key text NOT NULL);
      CREATE TABLE project_member_roles (project_id uuid NOT NULL, user_id uuid NOT NULL, role_id uuid NOT NULL);
      INSERT INTO projects(id,owner_id) VALUES ('${projectId}','${ownerId}');
      INSERT INTO project_members VALUES ('${projectId}','${actorId}'), ('${projectId}','${targetId}'),
        ('${projectId}','${managerId}'), ('${projectId}','${assignerId}');
      INSERT INTO project_roles(id,project_id,name,color,position) VALUES
        ('${managerRoleId}','${projectId}','Менеджер','#AAAAAA',4),
        ('${assignRoleId}','${projectId}','Назначающий','#AAAAAA',3),
        ('${statusRoleId}','${projectId}','Статусы','#AAAAAA',2),
        ('${deleteRoleId}','${projectId}','Удаление','#AAAAAA',1);
      INSERT INTO project_role_permissions VALUES
        ('${managerRoleId}','project.roles.manage'),
        ('${assignRoleId}','project.roles.assign'),
        ('${assignRoleId}','project.posts.status.manage'),
        ('${statusRoleId}','project.posts.status.manage'),
        ('${deleteRoleId}','project.posts.delete');
      INSERT INTO project_member_roles VALUES
        ('${projectId}','${actorId}','${managerRoleId}'),
        ('${projectId}','${actorId}','${assignRoleId}'),
        ('${projectId}','${managerId}','${managerRoleId}'),
        ('${projectId}','${assignerId}','${assignRoleId}');
    `);
    const query: DbQuery = async <T>(sql: string, params: unknown[] = []) => {
      const result = await db.query<T>(sql, params);
      return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
    };
    repository = new ProjectManagementRepository({
      query,
      transaction: async <T>(work: (run: DbQuery) => Promise<T>) => db.transaction((tx) =>
        work(async <R>(sql: string, params: unknown[] = []) => {
          const result = await tx.query<R>(sql, params);
          return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
        })),
    } as Database);
    service = new ProjectManagementService(repository);
  });

  afterAll(async () => { await db?.close(); });

  it("combines permissions from all assigned roles and gives the owner every permission", async () => {
    expect(await service.permissions(projectId, actorId)).toEqual(expect.arrayContaining([
      "project.roles.manage", "project.roles.assign", "project.posts.status.manage",
    ]));
    expect(await service.permissions(projectId, actorId)).not.toContain("project.posts.delete");
    expect(await service.permissions(projectId, ownerId)).toEqual(PERMISSION_KEYS);
  });

  it("separates managing roles from assigning them", async () => {
    await expect(service.setMemberRoles(projectId, targetId, [statusRoleId], managerId)).rejects.toThrow("Недостаточно прав");
    await expect(service.createRole(projectId, { name: "Новая", color: "#AAAAAA", permissions: [] }, assignerId))
      .rejects.toThrow("Недостаточно прав");
    expect(await service.setMemberRoles(projectId, targetId, [statusRoleId], actorId)).toEqual([statusRoleId]);
  });

  it("uses the highest assigned role for delegation and does not require owning a ready role's rights", async () => {
    await expect(service.setMemberRoles(projectId, targetId, [managerRoleId], actorId))
      .rejects.toThrow("своего уровня или выше");
    try {
      expect(await service.setMemberRoles(projectId, targetId, [assignRoleId, deleteRoleId], actorId))
        .toEqual([assignRoleId, deleteRoleId]);
      expect(await service.permissions(projectId, targetId)).toContain("project.posts.delete");
    } finally {
      await service.setMemberRoles(projectId, targetId, [statusRoleId], ownerId);
    }
  });

  it("allows self-assignment of lower roles but not changing one's highest role", async () => {
    try {
      expect(await service.setMemberRoles(projectId, assignerId, [assignRoleId, deleteRoleId], assignerId))
        .toEqual([assignRoleId, deleteRoleId]);
      expect(await service.permissions(projectId, assignerId)).toContain("project.posts.delete");
      await expect(service.setMemberRoles(projectId, assignerId, [deleteRoleId], assignerId))
        .rejects.toThrow("своего уровня или выше");
    } finally {
      await service.setMemberRoles(projectId, assignerId, [assignRoleId], ownerId);
    }
  });

  it("can change a lower role without touching the recipient's higher role", async () => {
    await service.setMemberRoles(projectId, targetId, [managerRoleId], ownerId);
    try {
      expect(await service.setMemberRoles(projectId, targetId, [managerRoleId, statusRoleId], actorId))
        .toEqual([managerRoleId, statusRoleId]);
      await expect(service.setMemberRoles(projectId, targetId, [statusRoleId], actorId))
        .rejects.toThrow("своего уровня или выше");
    } finally {
      await service.setMemberRoles(projectId, targetId, [statusRoleId], ownerId);
    }
  });

  it("never assigns roles to the owner", async () => {
    await expect(service.setMemberRoles(projectId, ownerId, [statusRoleId], ownerId))
      .rejects.toThrow("Владелец имеет все права без ролей");
    await expect(service.setMemberRoles(projectId, ownerId, [statusRoleId], actorId))
      .rejects.toThrow("Владелец имеет все права без ролей");
  });

  it("does not let a manager edit or move lower roles with unowned rights", async () => {
    await expect(service.updateRole(projectId, deleteRoleId,
      { name: "Удаление", color: "#AAAAAA", permissions: [] }, actorId)).rejects.toThrow("правами, которых у вас нет");
    await expect(service.createRole(projectId,
      { name: "Новая", color: "#AAAAAA", permissions: ["project.posts.delete"] }, actorId))
      .rejects.toThrow("права, которых у вас нет");
    await expect(service.reorderRoles(projectId,
      [managerRoleId, assignRoleId, deleteRoleId, statusRoleId], actorId)).rejects.toThrow("недоступными правами");
  });
});

it("migrates existing broad role permissions without losing capabilities", async () => {
  const db = await PGlite.create();
  try {
    await db.exec(`
      CREATE TABLE permissions (key text PRIMARY KEY, label text NOT NULL);
      CREATE TABLE project_role_permissions (role_id uuid NOT NULL, permission_key text NOT NULL
        REFERENCES permissions(key) ON DELETE CASCADE, PRIMARY KEY (role_id, permission_key));
      INSERT INTO permissions VALUES ('project.roles.manage','Старое управление'),
        ('project.posts.manage','Старая модерация');
      INSERT INTO project_role_permissions VALUES ('${managerRoleId}','project.roles.manage'),
        ('${managerRoleId}','project.posts.manage');
    `);
    await db.exec(await readFile(resolve(process.cwd(), "migrations/007_split_role_permissions.sql"), "utf8"));
    const result = await db.query<{ permission_key: string }>(
      "SELECT permission_key FROM project_role_permissions ORDER BY permission_key");
    expect(result.rows.map((row) => row.permission_key)).toEqual([
      "project.posts.classification.manage", "project.posts.delete", "project.posts.status.manage",
      "project.roles.assign", "project.roles.manage",
    ].sort());
  } finally { await db.close(); }
});
