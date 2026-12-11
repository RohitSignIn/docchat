import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { config } from "./config.js";

/**
 * One tiny interface over two engines:
 *  - DATABASE_URL set   -> real Postgres + pgvector (production / Neon / Supabase)
 *  - DATABASE_URL empty -> embedded PGlite (Postgres compiled to WASM) with pgvector, persisted to disk.
 * Same SQL runs on both, so local dev needs zero setup and prod uses a managed database.
 */
export interface Queryable {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}
interface Db extends Queryable {
  exec(sql: string): Promise<void>;
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  kind: "postgres" | "pglite";
}

async function createDb(): Promise<Db> {
  if (config.DATABASE_URL) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({
      connectionString: config.DATABASE_URL,
      max: 5,
      ssl: /sslmode=require|neon\.tech|supabase/.test(config.DATABASE_URL) ? { rejectUnauthorized: false } : undefined,
    });
    return {
      kind: "postgres",
      query: (sql, params) => pool.query(sql, params as any[]) as any,
      exec: async (sql) => {
        // Serverless cold starts run migrations concurrently; CREATE ... IF NOT EXISTS still races in
        // Postgres catalogs, so serialise them with an advisory lock held on one connection.
        const client = await pool.connect();
        try {
          await client.query("SELECT pg_advisory_lock(727001)");
          await client.query(sql);
        } finally {
          await client.query("SELECT pg_advisory_unlock(727001)").catch(() => {});
          client.release();
        }
      },
      tx: async (fn) => {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const out = await fn({ query: (s, p) => client.query(s, p as any[]) as any });
          await client.query("COMMIT");
          return out;
        } catch (e) {
          await client.query("ROLLBACK");
          throw e;
        } finally {
          client.release();
        }
      },
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { vector } = await import("@electric-sql/pglite-pgvector");
  mkdirSync(config.PGLITE_DIR, { recursive: true });
  const lite = await PGlite.create(config.PGLITE_DIR, { extensions: { vector } });
  return {
    kind: "pglite",
    query: (sql, params) => lite.query(sql, params as any[]) as any,
    exec: async (sql) => {
      await lite.exec(sql);
    },
    tx: (fn) => lite.transaction((t) => fn({ query: (s, p) => t.query(s, p as any[]) as any })),
  };
}

export const db = await createDb();

export async function migrate() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  await db.exec(readFileSync(path.join(here, "schema.sql"), "utf8"));
  // Ingestion runs in the request's process. On serverless many instances boot concurrently, so only
  // reap jobs that are clearly dead (older than the max function duration), never ones still running elsewhere.
  await db.query(
    `UPDATE document_versions SET status='failed', error='Processing was interrupted. Please re-upload.'
     WHERE status='processing' AND created_at < now() - interval '10 minutes'`,
  );
}

export const toVector = (v: number[]) => `[${v.join(",")}]`;
