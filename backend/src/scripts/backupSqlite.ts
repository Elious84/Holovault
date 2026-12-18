import SQLite from 'better-sqlite3';
import { chmodSync, openSync, closeSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from '../config.ts';
export async function backupSqlite(source: string, destination: string) {
  const db = new SQLite(source, { readonly: true, fileMustExist: true });
  try {
    db.prepare('SELECT name FROM schema_migrations LIMIT 1').get();
    closeSync(openSync(destination, 'wx', 0o600));
    await db.backup(destination);
    chmodSync(destination, 0o600);
    const restored = new SQLite(destination, { readonly: true, fileMustExist: true });
    try {
      if (restored.pragma('integrity_check', { simple: true }) !== 'ok' || restored.prepare('PRAGMA foreign_key_check').all().length) throw Error('Sauvegarde non valide');
    } finally {
      restored.close();
    }
  } finally {
    db.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const config = loadConfig();
  if (config.DATABASE_URL || !process.argv[2]) throw Error('Base SQLite locale et destination nouvelle obligatoires');
  await backupSqlite(config.dbPath, process.argv[2]);
  console.log('Copie SQLite vérifiée');
}
