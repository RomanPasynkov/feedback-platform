import "reflect-metadata";
import { PGlite } from "@electric-sql/pglite";
import fastifyCookie from "@fastify/cookie";
import { ValidationPipe } from "@nestjs/common";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module";
import { Database, type DbQuery } from "../../database/database.module";

describe("comments HTTP flow", () => {
  let db: PGlite;
  let app: NestFastifyApplication;
  let projectId: string;
  let owner: Account;
  let author: Account;
  let moderator: Account;
  type Account = { id: string; cookie: string };

  beforeAll(async () => {
    db = await PGlite.create();
    const migrations = resolve("migrations");
    for (const file of (await readdir(migrations)).filter((name) => name.endsWith(".sql")).sort()) {
      await db.exec(await readFile(resolve(migrations, file), "utf8"));
    }
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(Database).useValue({
      query: async <T>(sql: string, params: unknown[] = []) => {
        const result = await db.query<T>(sql, params);
        return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
      },
      transaction: async <T>(work: (query: DbQuery) => Promise<T>) => db.transaction((tx) =>
        work(async <R>(sql: string, params: unknown[] = []) => {
          const result = await tx.query<R>(sql, params);
          return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
        })),
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.register(fastifyCookie);
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    owner = await register("owner");
    author = await register("author");
    moderator = await register("moderator");
    const project = await request("POST", "/projects", owner, { name: "Комментарии", description: "" });
    expect(project.statusCode, project.body).toBe(201);
    projectId = project.json().id;
    expect((await request("POST", `/projects/${projectId}/join`, moderator)).statusCode).toBe(201);
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, account?: Account, payload?: object) {
    return app.inject({ method, url: `/api${path}`, headers: account ? { cookie: account.cookie } : {}, payload });
  }

  async function register(name: string): Promise<Account> {
    const response = await request("POST", "/auth/register", undefined, {
      displayName: name, email: `${name}@example.com`, password: "temporary-test-password",
    });
    expect(response.statusCode, response.body).toBe(201);
    return { id: response.json().id, cookie: String(response.headers["set-cookie"]).split(";")[0] };
  }

  async function createPost(): Promise<string> {
    const response = await request("POST", "/posts", owner, {
      projectId, title: "Публикация", description: "Описание публикации", type: null, tags: [],
    });
    expect(response.statusCode, response.body).toBe(201);
    return response.json().id;
  }

  async function createComment(postId: string): Promise<string> {
    const response = await request("POST", `/posts/${postId}/comments`, author, { body: "  Первый комментарий  " });
    expect(response.statusCode, response.body).toBe(201);
    expect(response.json()).toMatchObject({ authorId: author.id, body: "Первый комментарий", score: 0, editedAt: null });
    return response.json().id;
  }

  it("allows public reading, validates text, and only lets the author edit or delete their own comment", async () => {
    const post = await createPost();
    const list = `/posts/${post}/comments`;
    expect((await request("GET", `/posts/${post}`)).json()).toMatchObject({ id: post, projectId });
    expect((await request("POST", list, undefined, { body: "Гость" })).statusCode).toBe(401);
    expect((await request("POST", list, author, { body: "  " })).statusCode).toBe(400);
    const id = await createComment(post);
    const path = `${list}/${id}`;
    expect((await request("GET", list)).json()).toMatchObject([{ id, authorName: "author", currentUserVote: 0 }]);
    expect((await request("PATCH", path, owner, { body: "Чужая правка" })).statusCode).toBe(403);
    const edited = await request("PATCH", path, author, { body: "Исправленный текст" });
    expect(edited.statusCode, edited.body).toBe(200);
    expect(edited.json()).toMatchObject({ body: "Исправленный текст", editedAt: expect.any(String) });
    expect((await request("DELETE", path, author)).statusCode).toBe(204);
    expect((await request("GET", list)).json()).toEqual([]);
  });

  it("limits the preview in chronological order without limiting the full thread", async () => {
    const post = await createPost();
    const path = `/posts/${post}/comments`;
    const ids: string[] = [];
    for (let index = 0; index < 5; index++) {
      const id = await createComment(post);
      ids.push(id);
      await db.query("UPDATE comments SET created_at=$2 WHERE id=$1", [id, new Date(Date.UTC(2026, 0, index + 1))]);
    }
    const preview = await request("GET", `${path}?limit=4`);
    expect(preview.statusCode, preview.body).toBe(200);
    expect(preview.json().map((item: { id: string }) => item.id)).toEqual(ids.slice(0, 4));
    expect((await request("GET", path)).json().map((item: { id: string }) => item.id)).toEqual(ids);
    expect((await request("GET", `${path}?limit=0`)).statusCode).toBe(400);
  });

  it("replaces or cancels votes, scopes comments to their post, and cascades on post deletion", async () => {
    const post = await createPost();
    const otherPost = await createPost();
    const id = await createComment(post);
    const votePath = `/posts/${post}/comments/${id}/vote`;
    expect((await request("POST", `/posts/${otherPost}/comments/${id}/vote`, owner, { value: 1 })).statusCode).toBe(404);
    expect((await request("POST", votePath, undefined, { value: 1 })).statusCode).toBe(401);
    expect((await request("POST", votePath, owner, { value: 2 })).statusCode).toBe(400);
    for (const value of [1, 1, -1, 0, 1]) {
      const response = await request("POST", votePath, owner, { value });
      expect(response.statusCode, response.body).toBe(200);
      expect(response.json()).toMatchObject({ id, score: value, currentUserVote: value });
    }
    expect((await request("GET", `/posts/${post}/comments`, author)).json())
      .toMatchObject([{ id, score: 1, currentUserVote: 0 }]);
    expect((await request("DELETE", `/posts/${post}`, owner)).statusCode).toBe(204);
    expect((await db.query("SELECT id FROM comments WHERE id=$1", [id])).rows).toEqual([]);
    expect((await db.query("SELECT value FROM comment_votes WHERE comment_id=$1", [id])).rows).toEqual([]);
  });

  it("keeps moderation of comments separate from moderation of posts", async () => {
    const post = await createPost();
    const id = await createComment(post);
    const path = `/posts/${post}/comments/${id}`;
    const roles = `/projects/${projectId}/roles`;
    const assignment = `/projects/${projectId}/members/${moderator.id}/roles`;
    const role = { name: "Модератор", color: "#ffffff", permissions: ["project.posts.delete"] };
    const created = await request("POST", roles, owner, role);
    expect(created.statusCode, created.body).toBe(201);
    const roleId = created.json().id;
    expect((await request("PUT", assignment, owner, { roleIds: [roleId] })).statusCode).toBe(200);
    expect((await request("DELETE", path, moderator)).statusCode).toBe(403);

    const updated = await request("PUT", `${roles}/${roleId}`, owner, { ...role, permissions: ["project.comments.delete"] });
    expect(updated.statusCode, updated.body).toBe(200);
    expect((await request("DELETE", `/posts/${post}`, moderator)).statusCode).toBe(403);
    expect((await request("PATCH", path, moderator, { body: "Чужая правка" })).statusCode).toBe(403);
    expect((await request("POST", `${path}/vote`, owner, { value: 1 })).statusCode).toBe(200);
    expect((await request("DELETE", path, moderator)).statusCode).toBe(204);
    expect((await db.query("SELECT value FROM comment_votes WHERE comment_id=$1", [id])).rows).toEqual([]);
  });
});
