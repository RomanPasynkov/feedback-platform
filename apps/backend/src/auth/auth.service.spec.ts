import type { FastifyRequest } from "fastify";
import { describe, expect, it } from "vitest";
import { AuthRepository, type UserRow } from "./auth.repository";
import { AuthService, SESSION_COOKIE } from "./auth.service";

function setup() {
  const users = new Map<string, UserRow>();
  const sessions = new Map<string, { userId: string; expiresAt: Date }>();
  const repository = {
    async createUser(id: string, email: string, displayName: string, passwordHash: string) {
      const row = { id, email, display_name: displayName, password_hash: passwordHash, avatar_id: null };
      users.set(email, row);
      return row;
    },
    async findUserByEmail(email: string) { return users.get(email); },
    async createSession(hash: Buffer, userId: string, expiresAt: Date) {
      sessions.set(hash.toString("hex"), { userId, expiresAt });
    },
    async findUserBySession(hash: Buffer) {
      const session = sessions.get(hash.toString("hex"));
      return session && session.expiresAt > new Date()
        ? [...users.values()].find((user) => user.id === session.userId)
        : undefined;
    },
    async deleteSession(hash: Buffer) { sessions.delete(hash.toString("hex")); },
    async recordAttempt() { return null; },
    async blockedUntil() { return null; },
    async clearRateLimit() {},
  } as unknown as AuthRepository;
  return { service: new AuthService(repository), users, sessions };
}

function requestWithToken(token: string): FastifyRequest {
  return { cookies: { [SESSION_COOKIE]: token } } as unknown as FastifyRequest;
}

describe("AuthService", () => {
  it("stores an Argon2id hash and only a hash of the session token", async () => {
    const { service, users, sessions } = setup();
    const { user, token } = await service.register({
      email: " Student@Example.com ", displayName: "Студент", password: "correct horse battery",
    });

    expect(user.email).toBe("student@example.com");
    expect(users.get(user.email)?.password_hash).toMatch(/^\$argon2id\$/);
    expect(users.get(user.email)?.password_hash).not.toContain("correct horse battery");
    expect(sessions.has(token)).toBe(false);
    expect(sessions.size).toBe(1);
    expect(await service.currentUser(requestWithToken(token))).toEqual(user);
  });

  it("checks the password and revokes the session on logout", async () => {
    const { service } = setup();
    await service.register({ email: "student@example.com", displayName: "Студент", password: "secure-passphrase" });
    await expect(service.login({ email: "student@example.com", password: "wrong" })).rejects.toThrow();

    const { token } = await service.login({ email: "student@example.com", password: "secure-passphrase" });
    const request = requestWithToken(token);
    expect(await service.currentUser(request)).not.toBeNull();
    await service.logout(request);
    expect(await service.currentUser(request)).toBeNull();
  });
});
