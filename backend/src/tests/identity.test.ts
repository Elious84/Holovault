import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseListings, gradeOf } from '../providers/ebayParse.ts';
import { detectDeals } from '../services/deals.ts';

const q = { name: 'Pikachu', localId: '12', setTotal: 100 };
const item = (suffix: string, i: number, seller = 's' + i) => ({
  title: 'Pikachu FR ' + suffix,
  itemId: String(i),
  seller: { username: seller },
  price: { currency: 'EUR', value: i ? '100' : '80' },
});
const group = (first: string, rest: string) =>
  parseListings(
    [0, 1, 2, 3, 4, 5].map((i) => item('12/100 ' + (i ? rest : first), i)),
    q,
    false,
  );
test('la cote exige le bon dénominateur, sans état contradictoire ni variation spéciale', () => {
  for (const s of [
    '12/101 NM',
    '12/100 13/100 NM',
    '12/100 NM abîmée',
    '12/100 NM reverse',
    '12/100 NM 1ère édition',
    '12/100 NM PSA 10 potentiel',
    '12/100 NM signé',
    '12/100 NM JAP',
    '12/100 NM x2',
  ]) {
    assert.equal(parseListings([item(s, 0)], q, false).length, 0, s);
  }
  assert.equal(gradeOf('CGC 9,5').value, 9.5);
});
test('aucun mélange de grades, de finitions ni de vendeurs dupliqués', () => {
  for (const [a, b] of [
    ['PSA 9', 'PSA 9,5'],
    ['PCA 10', 'PSA 10'],
    ['NM holo', 'NM'],
    ['Mint', 'NM'],
    ['NM', 'très bon état'],
  ] as const)
    assert.equal(detectDeals(group(a, b), 100).length, 0, a);
  assert.equal(detectDeals(group('PSA 9,5', 'PSA 9.5'), 100).length, 1);
  const dup = parseListings(
    [0, 1, 2, 3, 4, 5].map((i) => item('12/100 NM', i, i === 5 ? 's1' : 's' + i)),
    q,
    false,
  );
  assert.equal(detectDeals(dup, 100).length, 0);
});
