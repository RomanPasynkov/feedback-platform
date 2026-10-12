const fs = require("node:fs/promises");
const path = require("node:path");
const { Client } = require("pg");

async function main() {
  if (!process.env.DATABASE_URL && process.env.USE_EXTERNAL_POSTGRES !== "1" && !process.env.PGHOST) {
    console.log("Локальная PGlite-база применяет миграции автоматически при запуске backend.");
    return;
  }
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ...(process.env.DATABASE_URL ? {} : {
      host: process.env.PGHOST ?? "127.0.0.1",
      port: Number(process.env.PGPORT ?? 5432),
      database: process.env.PGDATABASE ?? "feedback",
      user: process.env.PGUSER ?? "feedback",
      password: process.env.PGPASSWORD ?? "feedback_local",
    }),
  });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const directory = path.join(__dirname, "..", "migrations");
    for (const name of (await fs.readdir(directory)).filter((file) => file.endsWith(".sql")).sort()) {
      const existing = await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name]);
      if (existing.rowCount) continue;
      await client.query(await fs.readFile(path.join(directory, name), "utf8"));
      await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [name]);
      console.log(`Applied ${name}`);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
