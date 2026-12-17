import { test } from 'node:test';
import assert from 'node:assert/strict';
import { premium } from './grading';
test('prime brute, relative et nette sans arrondi flottant', () => {
  assert.deepEqual(premium(100, 125, 30), { gross: 25, ratio: 0.25, net: -5 });
  assert.equal(premium(0.1, 0.3, 0.2)?.net, 0);
  assert.equal(premium(100, 125, null)?.net, null);
  assert.equal(premium(null, 125, 1), null);
  assert.equal(premium(100, null, 1), null);
  assert.equal(premium(100, 125, -2)?.net, null);
});
