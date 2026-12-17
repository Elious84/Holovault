// Accès base de données derrière Kysely :
//  - SQLite (better-sqlite3) en local, fichier backend/data/holovault.sqlite ;
//  - PostgreSQL (Supabase) en ligne, dès que DATABASE_URL est défini.
// Les dépôts (src/repos) n'utilisent que Kysely : ils fonctionnent à l'identique sur les deux.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import SQLite from 'better-sqlite3';
import { CompiledQuery, Kysely, PostgresDialect, SqliteDialect, sql, type Dialect } from 'kysely';
import pg from 'pg';
import type { Database } from './schema.ts';
import { logger } from '../logger.ts';

const log = logger('db');
export const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations');

export type DB = Kysely<Database>;
export type DbKind = 'sqlite' | 'postgres';

export interface DbHandle {
  db: DB;
  kind: DbKind;
  close: () => Promise<void>;
}

// PostgreSQL renvoie les entiers 64 bits (COUNT) et les NUMERIC en texte : on les veut en nombres.
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1700, (v) => Number(v));

/** Ouvre la base indiquée par la configuration et applique les migrations manquantes. */
export async function openDatabase(target: { url?: string; schema?: string; file?: string }): Promise<DbHandle> {
  if (target.url) {
    const schema = target.schema;
    if (schema && !/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('DATABASE_SCHEMA invalide');
    const pool = new pg.Pool({
      connectionString: target.url,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      // Supabase impose TLS ; le certificat du pooler n'est pas signé par une autorité publique
      ssl: /localhost|127\.0\.0\.1/.test(target.url) ? undefined : { rejectUnauthorized: false },
    });
    // Schéma dédié : toutes les tables HoloVault y vivent (créé à l'avance, voir docs/10-deploiement.md)
    const onCreateConnection = schema
      ? async (c: { executeQuery: (q: CompiledQuery) => Promise<unknown> }) => {
          await c.executeQuery(CompiledQuery.raw(`SET search_path TO ${schema}`));
        }
      : undefined;
    return openWithDialect(new PostgresDialect({ pool, onCreateConnection }), 'postgres');
  }
  const file = target.file ?? ':memory:';
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new SQLite(file);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');
  sqlite.pragma('synchronous = NORMAL');
  return openWithDialect(new SqliteDialect({ database: sqlite }), 'sqlite');
}

/** Utilisé aussi par les tests (PostgreSQL embarqué). */
export async function openWithDialect(dialect: Dialect, kind: DbKind): Promise<DbHandle> {
  const db = new Kysely<Database>({ dialect });
  try {
    await runMigrations(db, kind);
  } catch (e) {
    await db.destroy();
    throw e;
  }
  return { db, kind, close: () => db.destroy() };
}

/** Applique, dans l'ordre, les fichiers migrations/<kind>/NNN_*.sql pas encore appliqués (un par transaction). */
export async function runMigrations(db: DB, kind: DbKind, dir = path.join(MIGRATIONS_DIR, kind)) {
  await sql`CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)`.execute(db);
  if (kind === 'postgres') await sql`ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY`.execute(db);
  const done = new Set((await sql<{ name: string }>`SELECT name FROM schema_migrations`.execute(db)).rows.map((r) => r.name));
  const files = readdirSync(dir).filter((f) => /^\d+_.*\.sql$/.test(f)).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const statements = splitStatements(readFileSync(path.join(dir, f), 'utf8'));
    await db.transaction().execute(async (trx) => {
      if (kind === 'postgres') {
        await sql`LOCK TABLE schema_migrations IN EXCLUSIVE MODE`.execute(trx);
        if ((await sql`SELECT name FROM schema_migrations WHERE name = ${f}`.execute(trx)).rows.length) return;
      }
      for (const st of statements) await sql.raw(st).execute(trx);
      await sql`INSERT INTO schema_migrations (name, applied_at) VALUES (${f}, ${new Date().toISOString()})`.execute(trx);
    });
    log.info(`migration appliquée (${kind}) : ${f}`);
  }
}

/** Découpe un fichier SQL en instructions (commentaires « -- » retirés ; pas de « ; » dans les chaînes). */
export function splitStatements(text: string) {
  return text
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}
