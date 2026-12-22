import "reflect-metadata";
import { PGlite } from "@electric-sql/pglite";
import fastifyCookie from "@fastify/cookie";
import { ValidationPipe } from "@nestjs/common";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../app.module";
import { Database, type DbQuery } from "../database/database.module";
import { registerAvatarUploadParser } from "./avatar-image";

describe("avatar uploads", () => {
  let db: PGlite;
  let app: NestFastifyApplication;
  let owner: { id: string; cookie: string };
  let member: { id: string; cookie: string };
  let projectId: string;
  let image: Buffer;

  beforeAll(async () => {
    db = await PGlite.create();
    for (const name of (await readdir("migrations")).filter((file) => file.endsWith(".sql")).sort()) {
      await db.exec(await readFile(resolve("migrations", name), "utf8"));
    }
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(Database).useValue({
      query: async <T>(sql: string, parameters: unknown[] = []) => {
        const result = await db.query<T>(sql, parameters);
        return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
      },
      transaction: async <T>(work: (query: DbQuery) => Promise<T>) => db.transaction((tx) =>
        work(async <R>(sql: string, parameters: unknown[] = []) => {
          const result = await tx.query<R>(sql, parameters);
          return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
        })),
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.register(fastifyCookie);
    registerAvatarUploadParser(app.getHttpAdapter().getInstance());
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    owner = await register("owner");
    member = await register("member");
    const project = await request("POST", "/projects", owner.cookie, { name: "Тест аватарок", description: "" });
    expect(project.statusCode, project.body).toBe(201);
    projectId = project.json().id;
    expect((await request("POST", `/projects/${projectId}/join`, member.cookie)).statusCode).toBe(201);
    image = await sharp({ create: { width: 320, height: 300, channels: 3, background: "#a473ff" } }).png().toBuffer();
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  function request(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", path: string, cookie?: string, payload?: object) {
    return app.inject({ method, url: `/api${path}`, payload, headers: {
      ...(cookie ? { cookie } : {}),
      ...(Buffer.isBuffer(payload) ? { "content-type": "application/octet-stream" } : {}),
    } });
  }

  async function register(name: string) {
    const response = await request("POST", "/auth/register", undefined,
      { email: `${name}@example.com`, displayName: name, password: "temporary-test-password" });
    expect(response.statusCode, response.body).toBe(201);
    expect(response.json()).toMatchObject({ avatarId: null });
    return { id: response.json().id, cookie: String(response.headers["set-cookie"]).split(";")[0] };
  }

  it("updates public author photos, rejects invalid files and removes old images", async () => {
    const post = await request("POST", "/posts", member.cookie,
      { projectId, title: "Первый пост", description: "Публикация для проверки аватара", type: null, tags: [] });
    expect(post.statusCode, post.body).toBe(201);
    const postPath = `/posts/${post.json().id}`;
    const comment = await request("POST", `${postPath}/comments`, member.cookie, { body: "Комментарий автора" });
    expect(comment.statusCode, comment.body).toBe(201);

    expect((await request("PUT", "/avatars/me", undefined, image)).statusCode).toBe(401);
    const uploaded = await request("PUT", "/avatars/me", member.cookie, image);
    expect(uploaded.statusCode, uploaded.body).toBe(200);
    const { avatarId } = uploaded.json();
    const path = `/avatars/users/${avatarId}`;
    const publicImage = await request("GET", path);
    expect(publicImage.statusCode).toBe(200);
    expect(publicImage.headers["content-type"]).toBe("image/webp");
    expect(await sharp(publicImage.rawPayload).metadata()).toMatchObject({ format: "webp", width: 256, height: 256 });
    expect((await request("GET", "/auth/me", member.cookie)).json()).toMatchObject({ avatarId });
    expect((await request("GET", postPath)).json()).toMatchObject({ authorAvatarId: avatarId });
    expect((await request("GET", `${postPath}/comments`)).json()).toMatchObject([{ authorAvatarId: avatarId }]);
    expect((await request("GET", `/projects/${projectId}/members`)).json()).toContainEqual(expect.objectContaining({ id: member.id, avatarId }));

    expect((await request("PUT", "/avatars/me", member.cookie, Buffer.from("<svg/>"))).statusCode).toBe(400);
    expect((await request("PUT", "/avatars/me", member.cookie, image.subarray(0, 30))).statusCode).toBe(400);
    expect((await request("PUT", "/avatars/me", member.cookie, Buffer.alloc(2 * 1024 * 1024 + 1))).statusCode).toBe(413);
    expect((await request("GET", path)).statusCode).toBe(200);

    const renamed = await request("PATCH", "/auth/profile", member.cookie, { email: "member@example.com", displayName: "Новое имя" });
    expect(renamed.statusCode, renamed.body).toBe(200);
    expect(renamed.json()).toMatchObject({ avatarId });
    const replacement = await request("PUT", "/avatars/me", member.cookie, image);
    const nextId = replacement.json().avatarId;
    expect(nextId).not.toBe(avatarId);
    expect((await request("GET", path)).statusCode).toBe(404);
    expect((await request("DELETE", "/avatars/me", member.cookie)).statusCode).toBe(204);
    expect((await request("GET", `/avatars/users/${nextId}`)).statusCode).toBe(404);
    expect((await request("GET", "/auth/me", member.cookie)).json()).toMatchObject({ avatarId: null });
  });

  it("lets the owner and holders of project.manage edit the project avatar", async () => {
    const path = `/avatars/projects/${projectId}`;
    expect((await request("PUT", path, member.cookie, image)).statusCode).toBe(403);
    const uploaded = await request("PUT", path, owner.cookie, image);
    expect(uploaded.statusCode, uploaded.body).toBe(200);
    const { avatarId } = uploaded.json();
    expect((await request("GET", "/projects")).json()).toMatchObject([{ id: projectId, avatarId }]);
    expect((await request("GET", `/projects/${projectId}`)).json()).toMatchObject({ avatarId });
    expect((await request("GET", `/avatars/projects/${avatarId}`)).statusCode).toBe(200);
    expect((await request("DELETE", path, member.cookie)).statusCode).toBe(403);

    const role = await request("POST", `/projects/${projectId}/roles`, owner.cookie,
      { name: "Редактор", color: "#a473ff", permissions: ["project.manage"] });
    expect(role.statusCode, role.body).toBe(201);
    const assigned = await request("PUT", `/projects/${projectId}/members/${member.id}/roles`, owner.cookie, { roleIds: [role.json().id] });
    expect(assigned.statusCode, assigned.body).toBe(200);
    expect((await request("DELETE", path, member.cookie)).statusCode).toBe(204);
    expect((await request("GET", `/avatars/projects/${avatarId}`)).statusCode).toBe(404);
    expect((await request("GET", `/projects/${projectId}`)).json()).toMatchObject({ avatarId: null });
  });
});
