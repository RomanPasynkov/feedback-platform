import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "../database/database.module";
import { ProjectsRepository } from "./projects.repository";

describe("project card role summary", () => {
  const ownerId = "00000000-0000-4000-8000-000000000001";
  const memberId = "00000000-0000-4000-8000-000000000002";
  const projectId = "00000000-0000-4000-8000-000000000003";
  let db: PGlite;
  let repository: ProjectsRepository;

  beforeAll(async () => {
    db = await PGlite.create();
    await db.exec(`
      CREATE TABLE projects (id uuid PRIMARY KEY, name text NOT NULL, description text NOT NULL,
        owner_id uuid, require_post_type boolean NOT NULL DEFAULT false,
        require_post_tag boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE project_avatars (project_id uuid PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE, id uuid NOT NULL);
      CREATE TABLE project_members (project_id uuid NOT NULL, user_id uuid NOT NULL);
      CREATE TABLE project_roles (id uuid PRIMARY KEY, project_id uuid NOT NULL, name text NOT NULL,
        color text NOT NULL, position integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE project_member_roles (project_id uuid NOT NULL, user_id uuid NOT NULL, role_id uuid NOT NULL);
      INSERT INTO projects(id,name,description,owner_id) VALUES
        ('${projectId}','Проект','Описание','${ownerId}');
      INSERT INTO project_members(project_id,user_id) VALUES
        ('${projectId}','${ownerId}'), ('${projectId}','${memberId}');
      INSERT INTO project_roles(id,project_id,name,color,position) VALUES
        ('00000000-0000-4000-8000-000000000004','${projectId}','Помощник','#2288FF',1),
        ('00000000-0000-4000-8000-000000000005','${projectId}','Модератор','#FF8844',2);
      INSERT INTO project_member_roles(project_id,user_id,role_id) VALUES
        ('${projectId}','${memberId}','00000000-0000-4000-8000-000000000004'),
        ('${projectId}','${memberId}','00000000-0000-4000-8000-000000000005');
    `);
    repository = new ProjectsRepository({
      query: async (sql: string, params: unknown[] = []) => {
        const result = await db.query(sql, params);
        return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
      },
    } as Database);
  });

  afterAll(async () => { await db?.close(); });

  it("returns the highest assigned role for the current member", async () => {
    const [project] = await repository.list(memberId);
    expect(project.topRole).toEqual({ name: "Модератор", color: "#FF8844" });
    expect(project.requirePostType).toBe(false);
    expect(project.requirePostTag).toBe(false);
    expect((await repository.findById(projectId, memberId))?.topRole).toEqual(project.topRole);
  });

  it("does not expose another member's role to the owner or a guest", async () => {
    expect((await repository.list(ownerId))[0].topRole).toBeNull();
    expect((await repository.list(null))[0].topRole).toBeNull();
  });
});
