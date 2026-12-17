import { test } from 'node:test';
import assert from 'node:assert/strict';
import { opportunity } from './opportunity';
test('poids connus et marge négative explicite', () => {
  const d = { offers: 20, discount: 50, captured_at: new Date(0).toISOString(), confidence: null };
  const s = opportunity(d, null, 0);
  assert.equal(s.weight, 55);
  assert.equal(s.score, 73);
  assert.equal(opportunity(d, -1, 0).weight, 70);
  assert.equal(opportunity({ ...d, confidence: { score: 100, factors: Array(2).fill({ label: '', points: 25, weight: 25 }) } }, 1, 0).score, 85);
});
