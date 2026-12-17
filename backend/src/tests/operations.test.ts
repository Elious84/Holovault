import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openTestDatabase } from './helpers.ts';
import { providersRepo } from '../repos/providersRepo.ts';
import { cadence } from '../services/cadence.ts';

test('cadence sur 24 h, sans double comptage ni prochain passage fictif', () => {
  const now = Date.UTC(2026, 11, 18, 12);
  const runs = [1, 2, 60].map((m) => ({ started_at: new Date(now - m * 60000).toISOString(), status: 'ok' }));
  assert.equal(cadence(runs, 15, now).covered, 2);
  assert.equal(cadence(runs, 15, now).expected, 96);
  assert.equal(cadence(runs.slice(2), 15, now).late, true);
  assert.equal(cadence([], 15, now).late, true);
});
test('deux processus ne démarrent pas le même cycle', async (t) => {
  const h = await openTestDatabase();
  t.after(h.close);
  const repo = providersRepo(h.db);
  const now = Date.now();
  assert.equal((await Promise.all([repo.claimMarket(now, 15), repo.claimMarket(now, 15)])).filter(Boolean).length, 1);
  assert.ok(await repo.claimMarket(now + 900000, 15));
});
