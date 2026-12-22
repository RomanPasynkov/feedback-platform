import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import type { Database, DbQuery } from "../database/database.module";
import { PostgresPostsRepository } from "./posts.repository";

describe("PostgresPostsRepository authors", () => {
  it("returns the current author name and handles a deleted account", async () => {
    const db = await PGlite.create();
    try {
      await db.exec(`
        CREATE TABLE users (id uuid PRIMARY KEY, display_name text NOT NULL);
        CREATE TABLE user_avatars (user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, id uuid NOT NULL);
        CREATE TABLE posts (id uuid PRIMARY KEY, project_id uuid NOT NULL,
          author_id uuid REFERENCES users(id) ON DELETE SET NULL, title text NOT NULL,
          description text NOT NULL, type text, status text, created_at timestamptz NOT NULL);
        CREATE TABLE post_tags (post_id uuid NOT NULL, project_id uuid NOT NULL, tag_key text NOT NULL);
        CREATE TABLE post_votes (post_id uuid NOT NULL, user_id uuid NOT NULL, value integer NOT NULL);
      `);
      const authorId = "00000000-0000-4000-8000-000000000001";
      const postId = "00000000-0000-4000-8000-000000000002";
      await db.query("INSERT INTO users(id, display_name) VALUES ($1, $2)", [authorId, "Первое имя"]);
      const query: DbQuery = async <T>(sql: string, params: unknown[] = []) => {
        const result = await db.query<T>(sql, params);
        return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
      };
      const repository = new PostgresPostsRepository({
        query,
        transaction: async <T>(work: (run: DbQuery) => Promise<T>) => db.transaction((tx) =>
          work(async <R>(sql: string, params: unknown[] = []) => {
            const result = await tx.query<R>(sql, params);
            return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
          })),
      } as Database);

      const created = await repository.create({
        id: postId, projectId: "00000000-0000-4000-8000-000000000003", authorId,
        title: "Идея", description: "Описание", type: null, tags: [], status: null,
        votes: {}, createdAt: new Date().toISOString(),
      });
      expect(created.authorName).toBe("Первое имя");

      await db.query("UPDATE users SET display_name = $2 WHERE id = $1", [authorId, "Новое имя"]);
      expect((await repository.findAll())[0].authorName).toBe("Новое имя");

      await db.query("DELETE FROM users WHERE id = $1", [authorId]);
      expect(await repository.findById(postId)).toMatchObject({ authorId: null, authorName: null });
    } finally {
      await db.close();
    }
  }, 20_000);
});
