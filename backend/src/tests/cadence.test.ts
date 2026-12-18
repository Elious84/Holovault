import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cadence, rotation } from '../services/cadence.ts';
test('créneaux distincts, intervalle moyen et rotation effective', () => {
  const now = 86400000;
  const jobs = [1, 2, 61, -1, 1441].map((age) => ({ status: 'ok', started_at: new Date(now - age * 60000).toISOString() }));
  jobs.push({ status: 'error', started_at: new Date(now - 1800000).toISOString() });
  const c = cadence(jobs, 15, now);
  assert.equal(c.covered, 2);
  assert.equal(c.expected, 96);
  assert.equal(c.meanMinutes, 30);
  assert.equal(c.gaps.length, 2);
  const rows = jobs.map((j) => ({ priceStatus: j.status, priceCheckedAt: j.started_at }));
  assert.deepEqual(rotation(rows, now), { total: 6, fresh: 3, failed: 1, overdue: 2, unseen: 0 });
});
