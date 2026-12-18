import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PGlite } from '@electric-sql/pglite';
import { openDatabase } from '../db/index.ts';
import { providersRepo } from '../repos/providersRepo.ts';
import { openTestDatabase } from './helpers.ts';
import { backupSqlite } from '../scripts/backupSqlite.ts';
test('restauration isolée du schéma et des métadonnées', async (t) => {
  const postgres = process.env.TEST_DB === 'postgres';
  const dir = mkdtempSync(join(tmpdir(), 'holovault-restore-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'source.sqlite'),
    copy = join(dir, 'copy.sqlite');
  const engine = postgres ? await PGlite.create() : undefined;
  const source = engine ? await openTestDatabase(engine) : await openDatabase({ file });
  let dump: Blob | undefined;
  try {
    await providersRepo(source.db).setMeta('test', 'point', 'avant');
    if (engine) dump = await engine.dumpDataDir();
    else {
      await backupSqlite(file, copy);
      await assert.rejects(backupSqlite(file, copy), { code: 'EEXIST' });
    }
    await providersRepo(source.db).setMeta('test', 'point', 'après');
  } finally {
    await source.close();
  }
  const restored = dump ? await openTestDatabase(await PGlite.create({ loadDataDir: dump })) : await openDatabase({ file: copy });
  try {
    assert.equal(await providersRepo(restored.db).getMeta('test', 'point'), 'avant');
    assert.deepEqual(await restored.db.selectFrom('outcomes').selectAll().execute(), []);
  } finally {
    await restored.close();
  }
});
