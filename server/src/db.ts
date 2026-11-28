// Подключение к базе. Один интерфейс для двух случаев:
//  - на сервере: настоящий PostgreSQL, адрес в переменной DATABASE_URL;
//  - локально и в тестах: PGlite — тот же Postgres, встроенный в Node (ничего ставить не нужно).
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Queryable {
  /** Несколько команд подряд без параметров — для миграций. */
  exec(sql: string): Promise<void>;
  /** Всё внутри fn выполняется одной транзакцией: либо целиком, либо никак. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations');

/** dataDir: папка для локальной базы; без неё база живёт в памяти (тесты). */
export async function createDb(opts: { url?: string; dataDir?: string } = {}): Promise<Db> {
  const url = opts.url ?? process.env.DATABASE_URL;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url });
    return {
      query: async (sql, params) => (await pool.query(sql, params as unknown[])).rows,
      exec: async (sql) => { await pool.query(sql); },
      tx: async (fn) => {
        const client = await pool.connect();
        try {
          await client.query('begin');
          const res = await fn({ query: async (sql, params) => (await client.query(sql, params as unknown[])).rows });
          await client.query('commit');
          return res;
        } catch (e) {
          await client.query('rollback');
          throw e;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  if (opts.dataDir) mkdirSync(opts.dataDir, { recursive: true });
  const lite = new PGlite(opts.dataDir);
  return {
    query: async (sql, params) => (await lite.query(sql, params as unknown[])).rows as never,
    exec: async (sql) => { await lite.exec(sql); },
    tx: (fn) => lite.transaction((t) => fn({ query: async (sql, params) => (await t.query(sql, params as unknown[])).rows as never })) as never,
    close: () => lite.close(),
  };
}

/** Применяет ещё не применённые миграции по порядку имён файлов. */
export async function migrate(db: Db): Promise<string[]> {
  await db.exec('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())');
  const done = new Set((await db.query<{ name: string }>('select name from schema_migrations')).map((r) => r.name));
  const applied: string[] = [];
  for (const name of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(name)) continue;
    await db.exec(`begin;\n${readFileSync(join(MIGRATIONS_DIR, name), 'utf8')}\ncommit;`);
    await db.query('insert into schema_migrations (name) values ($1)', [name]);
    applied.push(name);
  }
  return applied;
}
