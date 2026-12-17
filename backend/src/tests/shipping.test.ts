import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippingFor } from '../providers/ebayParse.ts';
test('port en euros natifs, livraison offerte explicite et données incomplètes', () => {
  const cost = { currency: 'EUR', value: '4.50' };
  assert.equal(shippingFor([{ shippingCost: cost }]), 4.5);
  assert.equal(shippingFor([{ shippingCost: { ...cost, value: '0' } }]), 0);
  assert.equal(shippingFor([{ shippingCost: { ...cost, convertedFromCurrency: 'USD' } }]), null);
  assert.equal(shippingFor([{ shippingCost: { ...cost, currency: 'USD' } }]), null);
  assert.equal(shippingFor([{ shippingCost: { ...cost, value: '' } }]), null);
  assert.equal(shippingFor([]), null);
});
