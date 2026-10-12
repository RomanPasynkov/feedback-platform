import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database, DbQuery } from "../database/database.module";
import { ProjectManagementRepository } from "./project-management.repository";
import { ProjectManagementService } from "./project-management.service";

describe("project post requirements", () => {
  const ownerId = "00000000-0000-4000-8000-000000000001";
  const projectId = "00000000-0000-4000-8000-000000000002";
  const typeKey = "00000000-0000-4000-8000-000000000003";
  const tagKey = "00000000-0000-4000-8000-000000000004";
  const statusKey = "00000000-0000-4000-8000-000000000005";
  const otherStatusKey = "00000000-0000-4000-8000-000000000006";
  let db: PGlite;
  let repository: ProjectManagementRepository;
  let service: ProjectManagementService;

  beforeAll(async () => {
    db = await PGlite.create();
    await db.exec(`
      CREATE TABLE projects (id uuid PRIMARY KEY, owner_id uuid,
        require_post_type boolean NOT NULL DEFAULT false, require_post_tag boolean NOT NULL DEFAULT false);
      CREATE TABLE project_types (project_id uuid NOT NULL, key uuid NOT NULL, name text NOT NULL,
        color text NOT NULL, position integer NOT NULL);
      CREATE TABLE project_tags (project_id uuid NOT NULL, key uuid NOT NULL, name text NOT NULL,
        color text NOT NULL, position integer NOT NULL);
      CREATE TABLE project_statuses (project_id uuid NOT NULL, key uuid NOT NULL, name text NOT NULL,
        color text NOT NULL, position integer NOT NULL, is_initial boolean NOT NULL DEFAULT false);
      INSERT INTO projects(id, owner_id) VALUES ('${projectId}', '${ownerId}');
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

  it("allows empty classification by default and requires catalog entries before enabling rules", async () => {
    expect(await service.validatePostClassification(projectId, null, [])).toBeNull();
    await expect(service.updatePostRequirements(projectId,
      { requirePostType: true, requirePostTag: true }, ownerId)).rejects.toThrow("Сначала добавьте хотя бы один тип");
    await repository.createCatalogItem(projectId, "types", typeKey, "Идея", "#AAAAAA", false);
    await expect(service.updatePostRequirements(projectId,
      { requirePostType: true, requirePostTag: true }, ownerId)).rejects.toThrow("Сначала добавьте хотя бы один тег");
  });

  it("allows statuses without an initial one and assigns a status only when selected", async () => {
    await repository.createCatalogItem(projectId, "tags", tagKey, "Сайт", "#AAAAAA", false);
    await repository.createCatalogItem(projectId, "statuses", statusKey, "Новый", "#AAAAAA", false);
    expect((await repository.catalog(projectId)).statuses[0].isInitial).toBe(false);
    expect(await service.updatePostRequirements(projectId,
      { requirePostType: true, requirePostTag: true }, ownerId)).toEqual({ requirePostType: true, requirePostTag: true });
    await expect(service.validatePostClassification(projectId, null, [])).rejects.toThrow("Выберите тип");
    await expect(service.validatePostClassification(projectId, typeKey, [])).rejects.toThrow("Выберите хотя бы один тег");
    expect(await service.validatePostClassification(projectId, typeKey, [tagKey])).toBeNull();
    await repository.updateCatalogItem(projectId, "statuses", statusKey, "Новый", "#AAAAAA", true);
    expect(await service.validatePostClassification(projectId, typeKey, [tagKey])).toBe(statusKey);
    await repository.updateCatalogItem(projectId, "statuses", statusKey, "Новый", "#AAAAAA", false);
    expect(await service.validatePostClassification(projectId, typeKey, [tagKey])).toBeNull();
  });

  it("does not delete the last required type or tag", async () => {
    await expect(service.deleteCatalogItem(projectId, "types", typeKey, ownerId)).rejects.toThrow("Нельзя удалить последний тип");
    await expect(service.deleteCatalogItem(projectId, "tags", tagKey, ownerId)).rejects.toThrow("Нельзя удалить последний тег");
    await service.updatePostRequirements(projectId, { requirePostType: false, requirePostTag: false }, ownerId);
    await service.deleteCatalogItem(projectId, "types", typeKey, ownerId);
    await service.deleteCatalogItem(projectId, "tags", tagKey, ownerId);
    expect(await service.validatePostClassification(projectId, null, [])).toBeNull();
  });

  it("allows deleting the initial status while other statuses remain", async () => {
    await repository.createCatalogItem(projectId, "statuses", otherStatusKey, "В работе", "#AAAAAA", false);
    await repository.updateCatalogItem(projectId, "statuses", statusKey, "Новый", "#AAAAAA", true);
    await service.deleteCatalogItem(projectId, "statuses", statusKey, ownerId);
    expect((await repository.catalog(projectId)).statuses).toEqual([
      { key: otherStatusKey, name: "В работе", color: "#AAAAAA", position: 2, isInitial: false },
    ]);
    expect(await service.validatePostClassification(projectId, null, [])).toBeNull();
  });
});
