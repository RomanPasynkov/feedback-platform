import "reflect-metadata";
import { PGlite } from "@electric-sql/pglite";
import fastifyCookie from "@fastify/cookie";
import { ValidationPipe } from "@nestjs/common";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../app.module";
import { Database, type DbQuery } from "../database/database.module";
import type { PostModerationDto } from "./post-moderation.dto";
import { wordViolation } from "./word-rules";

type Account = { id: string; cookie: string };
const description = "Подробное описание для проверки публикации.";
const defaultSettings: PostModerationDto = {
  words: { enabled: false, rules: [] },
  rate: { enabled: false, maxPosts: 3, windowMinutes: 10 },
  duplicates: { enabled: false, windowHours: 24 },
};

describe("post moderation HTTP", () => {
  let db: PGlite;
  let app: NestFastifyApplication;
  let owner: Account;
  let author: Account;

  beforeAll(async () => {
    db = await PGlite.create();
    for (const name of (await readdir("migrations")).filter((file) => file.endsWith(".sql")).sort()) {
      await db.exec(await readFile(resolve("migrations", name), "utf8"));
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
    owner = await register("owner");
    author = await register("author");
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    await db?.close();
  });

  function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, account?: Account, payload?: object) {
    return app.inject({ method, url: `/api${path}`, payload, headers: account ? { cookie: account.cookie } : {} });
  }

  async function register(name: string): Promise<Account> {
    const response = await request("POST", "/auth/register", undefined,
      { email: `${name}@example.test`, displayName: name, password: "temporary-test-password" });
    expect(response.statusCode, response.body).toBe(201);
    return { id: response.json().id, cookie: String(response.headers["set-cookie"]).split(";")[0] };
  }

  async function createProject(name: string): Promise<string> {
    const response = await request("POST", "/projects", owner, { name, description: "" });
    expect(response.statusCode, response.body).toBe(201);
    return response.json().id;
  }

  async function publish(projectId: string, title: string, account = author, body = description) {
    return request("POST", "/posts", account, { projectId, title, description: body, type: null, tags: [] });
  }

  it("protects the settings, validates rules and rejects matching post edits and submissions", async () => {
    const projectId = await createProject("Фильтр слов");
    const path = `/projects/${projectId}/moderation`;
    const settings: PostModerationDto = { ...defaultSettings,
      words: { enabled: true, rules: [{ text: "спам", match: "whole", caseSensitive: false }] } };
    expect((await request("GET", path, owner)).json()).toEqual(defaultSettings);
    expect((await request("GET", path)).statusCode).toBe(401);
    expect((await request("GET", path, author)).statusCode).toBe(403);
    expect((await request("PUT", path, author, settings)).statusCode).toBe(403);
    const invalid = { ...settings, words: { enabled: true, rules: [[]] } };
    expect((await request("PUT", path, owner, invalid)).statusCode).toBe(400);

    expect((await request("POST", `${path}/preview`, owner, {})).statusCode).toBe(404);

    const saved = await request("PUT", path, owner, settings);
    expect(saved.statusCode, saved.body).toBe(200);
    expect((await request("GET", path, owner)).json()).toEqual(settings);
    const blocked = await publish(projectId, "Тут СПАМ!");
    expect(blocked.statusCode, blocked.body).toBe(422);
    expect(blocked.json()).toMatchObject({ code: "POST_WORD_RULE" });
    const members = await request("GET", `/projects/${projectId}/members`);
    expect(members.json().map((member: Account) => member.id)).not.toContain(author.id);

    const accepted = await publish(projectId, "Обсуждаем антиспам");
    expect(accepted.statusCode, accepted.body).toBe(201);
    const post = `/posts/${accepted.json().id}`;
    expect((await request("PATCH", `${post}/content`, author, { title: "Тут спам!", description })).statusCode).toBe(422);
    expect((await request("GET", post)).json().title).toBe("Обсуждаем антиспам");
    expect((await request("POST", `${post}/comments`, author, { body: "Комментарий про спам" })).statusCode).toBe(201);
    expect((await request("PUT", path, owner, { ...settings, words: { ...settings.words, enabled: false } })).statusCode).toBe(200);
    expect((await publish(projectId, "Тут СПАМ!")).statusCode).toBe(201);
  });

  it("checks duplicate text in existing posts by the same author and excludes the edited post", async () => {
    const projectId = await createProject("Проверка дубликатов");
    expect((await request("PUT", `/projects/${projectId}/moderation`, owner,
      { ...defaultSettings, duplicates: { enabled: true, windowHours: 24 } })).statusCode).toBe(200);
    const first = await publish(projectId, "Маршрут к реке");
    expect(first.statusCode, first.body).toBe(201);
    const postPath = `/posts/${first.json().id}`;
    const repeated = await publish(projectId, "МАРШРУТ  К РЕКЕ");
    expect(repeated.statusCode, repeated.body).toBe(409);
    expect(repeated.json().code).toBe("POST_DUPLICATE");
    expect((await request("PATCH", `${postPath}/content`, author, { title: "Маршрут к реке", description })).statusCode).toBe(200);
    expect((await publish(projectId, "Маршрут к реке", owner)).statusCode).toBe(201);
    expect((await request("DELETE", postPath, author)).statusCode).toBe(204);
    expect((await publish(projectId, "Маршрут к реке")).statusCode).toBe(201);
  });

  it("enforces the rate limit on concurrent posts, allows edits and frees a slot after deletion", async () => {
    const projectId = await createProject("Лимит публикаций");
    expect((await request("PUT", `/projects/${projectId}/moderation`, owner,
      { ...defaultSettings, rate: { enabled: true, maxPosts: 1, windowMinutes: 10 } })).statusCode).toBe(200);
    const responses = await Promise.all([publish(projectId, "Первая идея"), publish(projectId, "Вторая идея")]);
    expect(responses.map((response) => response.statusCode).sort()).toEqual([201, 429]);
    expect(responses.find((response) => response.statusCode === 429)?.json()).toMatchObject({
      code: "POST_RATE_LIMIT", retryAfterSeconds: expect.any(Number),
    });
    const id = responses.find((response) => response.statusCode === 201)!.json().id;
    expect((await request("PATCH", `/posts/${id}/content`, author, { title: "Редактирование", description })).statusCode).toBe(200);
    expect((await request("DELETE", `/posts/${id}`, author)).statusCode).toBe(204);
    expect((await publish(projectId, "Следующая идея")).statusCode).toBe(201);
  });
});

it("supports Unicode word boundaries, all matching modes and literal phrases", () => {
  const violations = (rule: PostModerationDto["words"]["rules"][number], title: string, description = "") =>
    Boolean(wordViolation({ enabled: true, rules: [rule] }, { title, description }));
  const rule = { text: "спам", match: "whole", caseSensitive: false } as const;
  expect(violations(rule, "СПАМ!")).toBe(true);
  expect(violations(rule, "спамер антиспам")).toBe(false);
  expect(violations(rule, "не_спам")).toBe(false);
  expect(violations({ ...rule, match: "prefix" }, "спамер")).toBe(true);
  expect(violations({ ...rule, match: "suffix" }, "антиспам")).toBe(true);
  expect(violations({ ...rule, match: "contains" }, "антиспамер")).toBe(true);
  expect(violations({ ...rule, caseSensitive: true }, "СПАМ")).toBe(false);
  expect(violations({ ...rule, text: "купи a*b" }, "заголовок", "КУПИ\n  a*b!")).toBe(true);
  expect(violations({ ...rule, text: "купи a*b" }, "Купи aaab!")).toBe(false);
});
