import assert from 'node:assert/strict';
import { test } from 'node:test';
import { margin } from './margin';
const fees = { shipping: '4,50', buyer: '2', sale: '120', rate: '10', fixed: '1', pack: '0.50', outgoing: '4', target: '10' };
test('marge nette et plafond avant port au centime', () => {
  assert.deepEqual(margin(85, fees), { paid: 91.5, net: 11, maximum: 86 });
  assert.equal(margin(85, { ...fees, sale: '90' }).net, -16);
  assert.equal(margin(85, { ...fees, target: '' }).maximum, null);
  assert.equal(margin(85, { ...fees, shipping: '0' }).paid, 87);
});
test('aucune hypothèse implicite ni frais négatifs', () => {
  for (const k of ['shipping', 'buyer', 'sale', 'rate', 'fixed', 'pack', 'outgoing'])
    for (const value of ['', '-1', '1.234', 'Infinity']) assert.equal(margin(85, { ...fees, [k]: value }).net, null);
  assert.equal(margin(85, { ...fees, rate: '101' }).net, null);
});
