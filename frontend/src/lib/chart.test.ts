import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extent, nearest, niceTicks } from './chart.ts';
import { pct, trend } from './format.ts';

test('graduations rondes', () => {
  assert.deepEqual(niceTicks(0, 100, 4), [0, 25, 50, 75, 100]);
  assert.deepEqual(niceTicks(12, 47, 4), [10, 20, 30, 40, 50]);
  assert.ok(niceTicks(5, 5).length >= 2, 'série constante');
});

test('étendue avec marge', () => {
  const [lo, hi] = extent([10, 20]);
  assert.ok(lo < 10 && hi > 20);
  assert.deepEqual(extent([]), [0, 1]);
});

test('point le plus proche', () => {
  const pts = [{ t: 0, v: 1 }, { t: 10, v: 2 }, { t: 20, v: 3 }];
  assert.equal(nearest(pts, 14)?.v, 2);
  assert.equal(nearest(pts, 16)?.v, 3);
  assert.equal(nearest([], 1), undefined);
});

test('formats français', () => {
  assert.equal(pct(0.1234), '+12,3 %');
  assert.equal(pct(null), '—');
  assert.equal(trend(-0.05), 'down');
  assert.equal(trend(null), 'none');
});
