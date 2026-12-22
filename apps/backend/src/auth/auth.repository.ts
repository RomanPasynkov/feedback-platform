import { Injectable } from "@nestjs/common";
import { Database } from "../database/database.module";

export interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  avatar_id: string | null;
}

@Injectable()
export class AuthRepository {
  constructor(private readonly database: Database) {}

  async createUser(id: string, email: string, displayName: string, passwordHash: string): Promise<UserRow> {
    const result = await this.database.query<UserRow>(
      "INSERT INTO users(id, email, display_name, password_hash) VALUES($1, $2, $3, $4) RETURNING id, email, display_name, password_hash, NULL::uuid AS avatar_id",
      [id, email, displayName, passwordHash],
    );
    return result.rows[0];
  }

  async findUserByEmail(email: string): Promise<UserRow | undefined> {
    const result = await this.database.query<UserRow>(
      `SELECT u.id, u.email, u.display_name, u.password_hash, a.id AS avatar_id
       FROM users u LEFT JOIN user_avatars a ON a.user_id = u.id WHERE u.email = $1`,
      [email],
    );
    return result.rows[0];
  }

  async findUserById(id: string): Promise<UserRow | undefined> {
    const result = await this.database.query<UserRow>(
      `SELECT u.id, u.email, u.display_name, u.password_hash, a.id AS avatar_id
       FROM users u LEFT JOIN user_avatars a ON a.user_id = u.id WHERE u.id = $1`, [id]);
    return result.rows[0];
  }

  async updateProfile(id: string, displayName: string, email: string): Promise<UserRow> {
    const result = await this.database.query<UserRow>(
      `UPDATE users SET display_name=$2, email=$3 WHERE id=$1
       RETURNING id, email, display_name, password_hash,
         (SELECT a.id FROM user_avatars a WHERE a.user_id = users.id) AS avatar_id`,
      [id, displayName, email]);
    return result.rows[0];
  }

  async changePassword(id: string, passwordHash: string, currentSessionHash: Buffer): Promise<void> {
    await this.database.transaction(async (query) => {
      await query("UPDATE users SET password_hash=$2 WHERE id=$1", [id, passwordHash]);
      await query("DELETE FROM auth_sessions WHERE user_id=$1 AND token_hash<>$2", [id, currentSessionHash]);
      await query("DELETE FROM password_reset_tokens WHERE user_id=$1", [id]);
    });
  }

  async createSession(tokenHash: Buffer, userId: string, expiresAt: Date): Promise<void> {
    await this.database.query(
      "INSERT INTO auth_sessions(token_hash, user_id, expires_at) VALUES($1, $2, $3)",
      [tokenHash, userId, expiresAt],
    );
  }

  async findUserBySession(tokenHash: Buffer): Promise<UserRow | undefined> {
    const result = await this.database.query<UserRow>(
      `SELECT u.id, u.email, u.display_name, u.password_hash, a.id AS avatar_id
       FROM auth_sessions s JOIN users u ON u.id = s.user_id
       LEFT JOIN user_avatars a ON a.user_id = u.id WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [tokenHash],
    );
    return result.rows[0];
  }

  async deleteSession(tokenHash: Buffer): Promise<void> {
    await this.database.query("DELETE FROM auth_sessions WHERE token_hash = $1", [tokenHash]);
  }

  async createPasswordReset(tokenHash: Buffer, userId: string, expiresAt: Date): Promise<void> {
    await this.database.transaction(async (query) => {
      await query("DELETE FROM password_reset_tokens WHERE user_id=$1", [userId]);
      await query("INSERT INTO password_reset_tokens(token_hash,user_id,expires_at) VALUES ($1,$2,$3)",
        [tokenHash, userId, expiresAt]);
    });
  }

  async consumePasswordReset(tokenHash: Buffer, passwordHash: string): Promise<boolean> {
    return this.database.transaction(async (query) => {
      const used = await query<{ user_id: string }>(`
        UPDATE password_reset_tokens SET used_at=now()
        WHERE token_hash=$1 AND used_at IS NULL AND expires_at>now()
        RETURNING user_id`, [tokenHash]);
      const userId = used.rows[0]?.user_id;
      if (!userId) return false;
      await query("UPDATE users SET password_hash=$2 WHERE id=$1", [userId, passwordHash]);
      await query("DELETE FROM auth_sessions WHERE user_id=$1", [userId]);
      await query("DELETE FROM password_reset_tokens WHERE user_id=$1", [userId]);
      return true;
    });
  }

  async blockedUntil(key: string): Promise<Date | null> {
    const result = await this.database.query<{ blocked_until: Date | null }>(
      "SELECT blocked_until FROM auth_rate_limits WHERE key=$1 AND blocked_until>now()", [key]);
    return result.rows[0]?.blocked_until ?? null;
  }

  async recordAttempt(key: string, maxAttempts: number, windowMinutes: number): Promise<Date | null> {
    const result = await this.database.query<{ blocked_until: Date | null }>(`
      INSERT INTO auth_rate_limits(key, attempts, window_started, blocked_until)
      VALUES ($1,1,now(),NULL)
      ON CONFLICT (key) DO UPDATE SET
        attempts = CASE WHEN auth_rate_limits.window_started < now() - ($3::int * interval '1 minute')
          THEN 1 ELSE auth_rate_limits.attempts + 1 END,
        window_started = CASE WHEN auth_rate_limits.window_started < now() - ($3::int * interval '1 minute')
          THEN now() ELSE auth_rate_limits.window_started END,
        blocked_until = CASE
          WHEN auth_rate_limits.window_started < now() - ($3::int * interval '1 minute') THEN NULL
          WHEN auth_rate_limits.attempts + 1 >= $2 THEN now() + ($3::int * interval '1 minute')
          ELSE auth_rate_limits.blocked_until END
      RETURNING blocked_until`, [key, maxAttempts, windowMinutes]);
    return result.rows[0]?.blocked_until ?? null;
  }

  async clearRateLimit(key: string): Promise<void> {
    await this.database.query("DELETE FROM auth_rate_limits WHERE key=$1", [key]);
  }
}
