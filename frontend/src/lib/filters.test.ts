import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateFilter, validateBudget } from './filters';
test('les filtres rapides conservent la recherche et retirent les contradictions', () => {
  let p = new URLSearchParams('q=Dracaufeu&min=1&priced=1');
  p = updateFilter(p, 'signal', 'unpriced');
  assert.equal(p.toString(), 'q=Dracaufeu&signal=unpriced');
  p = updateFilter(p, 'max', '0');
  assert.equal(p.toString(), 'q=Dracaufeu&max=0');
  for (const x of ['min=-1', 'max=1.234', 'min=5&max=4', 'min=NaN']) assert.ok(validateBudget(new URLSearchParams(x)));
  assert.equal(validateBudget(new URLSearchParams('min=0&max=0')), '');
});
