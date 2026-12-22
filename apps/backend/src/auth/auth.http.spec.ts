import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import fastifyCookie from "@fastify/cookie";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../app.module";
import { ProjectsService } from "../projects/projects.service";
import { ProjectManagementService } from "../projects/project-management.service";
import { POSTS_REPOSITORY } from "../posts/posts.repository";
import { InMemoryPostsRepository } from "../../test/fixtures/in-memory-posts.repository";
import { AuthRepository, type UserRow } from "./auth.repository";

describe("HTTP auth flow", () => {
  let app: NestFastifyApplication;
  const users = new Map<string, UserRow>();
  const sessions = new Map<string, string>();

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(POSTS_REPOSITORY)
      .useClass(InMemoryPostsRepository)
      .overrideProvider(ProjectsService)
      .useValue({ ensureMember: async () => {}, requireOwner: async () => {} })
      .overrideProvider(ProjectManagementService)
      .useValue({ validatePostClassification: async () => "new", requirePermission: async () => {} })
      .overrideProvider(AuthRepository)
      .useValue({
        async createUser(id: string, email: string, displayName: string, passwordHash: string) {
          const user = { id, email, display_name: displayName, password_hash: passwordHash, avatar_id: null };
          users.set(email, user);
          return user;
        },
        async findUserByEmail(email: string) { return users.get(email); },
        async findUserById(id: string) { return [...users.values()].find((user) => user.id === id); },
        async updateProfile(id: string, displayName: string, email: string) {
          const user = [...users.values()].find((item) => item.id === id);
          if (!user) throw new Error("User not found");
          if (users.has(email) && users.get(email)?.id !== id) throw Object.assign(new Error("Duplicate email"), { code: "23505" });
          users.delete(user.email);
          const updated = { ...user, display_name: displayName, email };
          users.set(email, updated);
          return updated;
        },
        async changePassword(id: string, passwordHash: string, currentSessionHash: Buffer) {
          const user = [...users.values()].find((item) => item.id === id);
          if (!user) throw new Error("User not found");
          users.set(user.email, { ...user, password_hash: passwordHash });
          for (const [hash, userId] of sessions) if (userId === id && hash !== currentSessionHash.toString("hex")) sessions.delete(hash);
        },
        async createSession(hash: Buffer, userId: string) { sessions.set(hash.toString("hex"), userId); },
        async findUserBySession(hash: Buffer) {
          const id = sessions.get(hash.toString("hex"));
          return [...users.values()].find((user) => user.id === id);
        },
        async deleteSession(hash: Buffer) { sessions.delete(hash.toString("hex")); },
        async recordAttempt() { return null; },
        async blockedUntil() { return null; },
        async clearRateLimit() {},
      })
      .compile();
    app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.register(fastifyCookie);
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => { await app?.close(); });

  it("registers, uses a cookie for posts, logs out and logs back in", async () => {
    const registration = await app.inject({
      method: "POST", url: "/api/auth/register",
      payload: { email: "STUDENT@example.com", displayName: "Студент", password: "long-secure-password" },
    });
    expect(registration.statusCode).toBe(201);
    expect(registration.json()).toMatchObject({ email: "student@example.com", displayName: "Студент" });
    expect(registration.body).not.toContain("password");
    const setCookie = String(registration.headers["set-cookie"]);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    const cookie = setCookie.split(";")[0];
    const token = cookie.split("=")[1];
    const hash = createHash("sha256").update(token).digest("hex");
    expect(sessions.has(hash)).toBe(true);

    const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.json()).toMatchObject({ email: "student@example.com" });

    const post = await app.inject({
      method: "POST", url: "/api/posts", headers: { cookie },
      payload: { projectId: "00000000-0000-4000-8000-000000000001", title: "Тестовая идея", description: "Подробное описание новой идеи", type: "idea", tags: [] },
    });
    expect(post.statusCode).toBe(201);

    const logout = await app.inject({ method: "POST", url: "/api/auth/logout", headers: { cookie } });
    expect(logout.statusCode).toBe(204);
    expect(sessions.has(hash)).toBe(false);
    const denied = await app.inject({
      method: "POST", url: "/api/posts", headers: { cookie },
      payload: { projectId: "00000000-0000-4000-8000-000000000001", title: "Ещё идея", description: "Подробное описание новой идеи", type: "idea", tags: [] },
    });
    expect(denied.statusCode).toBe(401);

    const badLogin = await app.inject({
      method: "POST", url: "/api/auth/login", payload: { email: "student@example.com", password: "wrong" },
    });
    expect(badLogin.statusCode).toBe(401);
    const login = await app.inject({
      method: "POST", url: "/api/auth/login", payload: { email: "student@example.com", password: "long-secure-password" },
    });
    expect(login.statusCode).toBe(200);
    expect(login.headers["set-cookie"]).toBeDefined();
  });

  it("updates profile and password only for an authenticated user", async () => {
    const denied = await app.inject({ method: "PATCH", url: "/api/auth/profile", payload: { displayName: "Новое имя", email: "student@example.com" } });
    expect(denied.statusCode).toBe(401);

    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "student@example.com", password: "long-secure-password" } });
    const cookie = String(login.headers["set-cookie"]).split(";")[0];
    const wrongEmail = await app.inject({ method: "PATCH", url: "/api/auth/profile", headers: { cookie },
      payload: { displayName: "Новое имя", email: "new@example.com" } });
    expect(wrongEmail.statusCode).toBe(401);

    const profile = await app.inject({ method: "PATCH", url: "/api/auth/profile", headers: { cookie },
      payload: { displayName: "Новое имя", email: "NEW@example.com", currentPassword: "long-secure-password" } });
    expect(profile.statusCode).toBe(200);
    expect(profile.json()).toMatchObject({ displayName: "Новое имя", email: "new@example.com" });
    const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.json()).toMatchObject({ displayName: "Новое имя", email: "new@example.com" });

    const wrongPassword = await app.inject({ method: "PATCH", url: "/api/auth/password", headers: { cookie },
      payload: { currentPassword: "wrong", newPassword: "another-long-password" } });
    expect(wrongPassword.statusCode).toBe(401);
    const password = await app.inject({ method: "PATCH", url: "/api/auth/password", headers: { cookie },
      payload: { currentPassword: "long-secure-password", newPassword: "another-long-password" } });
    expect(password.statusCode).toBe(204);
    expect((await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } })).json()).toMatchObject({ email: "new@example.com" });
    expect((await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "new@example.com", password: "long-secure-password" } })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "new@example.com", password: "another-long-password" } })).statusCode).toBe(200);
  });
});
