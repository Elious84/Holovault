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
  const pts = [
    { t: 0, v: 1 },
    { t: 10, v: 2 },
    { t: 20, v: 3 },
  ];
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

import { timeAxis, cursorPoints } from './chart.ts';
test('les observations intrajournalières utilisent toute la largeur', () => {
  const axis = timeAxis(1000, 3601000, 3);
  assert.deepEqual(axis.dates, [1000, 1801000, 3601000]);
  assert.equal(axis.hourly, true);
  const one = timeAxis(1000, 1000, 3);
  assert.equal((one.t0 + one.t1) / 2, 1000);
});
test('le curseur ne prolonge pas le réel dans la prévision', () => {
  const real = {
      points: [
        { t: 1, v: 1 },
        { t: 2, v: 2 },
      ],
    },
    future = {
      points: [
        { t: 2, v: 2 },
        { t: 3, v: 3 },
      ],
    };
  assert.deepEqual(
    cursorPoints([real, future], 3).map((x) => x.p.v),
    [3],
  );
  assert.deepEqual(
    cursorPoints([real, future], 1).map((x) => x.p.v),
    [1],
  );
  assert.equal(cursorPoints([real, future], 2).length, 2);
});
