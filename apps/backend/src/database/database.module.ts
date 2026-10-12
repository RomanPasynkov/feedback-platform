import { Global, Injectable, Logger, Module, OnModuleDestroy } from "@nestjs/common";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";

const backendRoot = resolve(__dirname, "../..");
const projectRoot = resolve(backendRoot, "../..");
const localDataDir = resolve(process.env.PGLITE_DATA_DIR ?? resolve(projectRoot, "data"));
const migrationsDir = resolve(backendRoot, "migrations");

export type DbQuery = <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[]; rowCount: number }>;

function useExternalPostgres(): boolean {
  return !!process.env.DATABASE_URL || process.env.USE_EXTERNAL_POSTGRES === "1" || !!process.env.PGHOST;
}

@Injectable()
export class Database implements OnModuleDestroy {
  private readonly logger = new Logger(Database.name);
  private readonly pool?: Pool;
  private local?: Promise<PGlite>;

  constructor() {
    if (process.env.NODE_ENV === "production" && !useExternalPostgres()) {
      throw new Error("Для production задайте DATABASE_URL или USE_EXTERNAL_POSTGRES=1");
    }
    if (useExternalPostgres()) {
      this.pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ...(process.env.DATABASE_URL ? {} : {
          host: process.env.PGHOST ?? "127.0.0.1",
          port: Number(process.env.PGPORT ?? 5432),
          database: process.env.PGDATABASE ?? "feedback",
          user: process.env.PGUSER ?? "feedback",
          password: process.env.PGPASSWORD ?? "feedback_local",
        }),
      });
      this.pool.on("error", (error: Error) => this.logger.warn(`Соединение с базой закрыто: ${error.message}`));
    }
  }

  async query<T>(sql: string, params: unknown[] = []): Promise<{ rows: T[]; rowCount: number }> {
    if (this.pool) {
      const result = await this.pool.query(sql, params);
      return { rows: result.rows as T[], rowCount: result.rowCount ?? 0 };
    }
    const db = await this.localDatabase();
    const result = await db.query(sql, params);
    return { rows: result.rows as T[], rowCount: result.affectedRows ?? result.rows.length };
  }

  async transaction<T>(work: (query: DbQuery) => Promise<T>): Promise<T> {
    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work(async <R>(sql: string, params: unknown[] = []) => {
          const response = await client.query(sql, params);
          return { rows: response.rows as R[], rowCount: response.rowCount ?? 0 };
        });
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }
    const db = await this.localDatabase();
    return db.transaction((tx) => work(async <R>(sql: string, params: unknown[] = []) => {
      const response = await tx.query(sql, params);
      return { rows: response.rows as R[], rowCount: response.affectedRows ?? response.rows.length };
    }));
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) await this.pool.end();
    if (this.local) await (await this.local).close();
  }

  private localDatabase(): Promise<PGlite> {
    if (!this.local) this.local = this.openLocalDatabase();
    return this.local;
  }

  private async openLocalDatabase(): Promise<PGlite> {
    const db = await PGlite.create(localDataDir);
    try {
      await db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
      const files = (await readdir(migrationsDir)).filter((name) => name.endsWith(".sql")).sort();
      for (const name of files) {
        const exists = await db.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name]);
        if (exists.rows.length) continue;
        await db.transaction(async (tx) => {
          await tx.exec(await readFile(resolve(migrationsDir, name), "utf8"));
          await tx.query("INSERT INTO schema_migrations(name) VALUES ($1)", [name]);
        });
        this.logger.log(`Применена миграция ${name}`);
      }
      this.logger.log(`Локальная база PGlite: ${localDataDir}`);
      return db;
    } catch (error) {
      await db.close();
      throw error;
    }
  }
}

@Global()
@Module({ providers: [Database], exports: [Database] })
export class DatabaseModule {}
