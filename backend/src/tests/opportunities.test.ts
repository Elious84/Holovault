import { test } from 'node:test';
import assert from 'node:assert/strict';
import { opportunities } from '../services/opportunities.ts';
import type { CardRow } from '../services/marketView.ts';
test('seuils inclusifs, pairs indépendants du budget, surchauffe et liquidité', () => {
  const rows = [80, 100, 100, 100, 100, 100].map(
    (median, i) =>
      ({
        id: String(i),
        set: { id: 'a' },
        rarity: 'Rare',
        price: { median, offers: 10, change7d: 0.1, change30d: 0.2, capturedAt: new Date().toISOString() },
        score: { score: 65, signal: i === 1 ? 'hot' : 'buy', reasons: [], warnings: [] },
      }) as unknown as CardRow,
  );
  const r = opportunities(rows, { max: 80 });
  assert.equal(r.value[0]?.discount, 20);
  assert.equal(r.momentum.length, 1);
  assert.equal(opportunities(rows.slice(0, 5), {}).value.length, 0);
  assert.equal(opportunities(rows, { offers: 11 }).top.length, 0);
  assert.equal(opportunities(rows, {}).hot.length, 1);
  assert.equal(opportunities(rows, {}).momentum.length, 5);
  rows[0]!.price!.change30d = null;
  assert.equal(opportunities(rows, { max: 80 }).momentum.length, 0);
});
