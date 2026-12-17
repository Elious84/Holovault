import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareSources } from '../services/sources.ts';
test('isole chaque source et ignore toute offre sans cote exploitable', async () => {
  const quote = { segment: 'raw' as const, median: 20, offers: 2, capturedAt: '2026-01-01T00:00:00Z' };
  const result = await compareSources('id', [
    { id: 'one', label: 'A', read: async () => [quote] },
    { id: 'two', label: 'B', read: async () => [{ ...quote, offers: 0 }] },
    {
      id: 'three',
      label: 'C',
      read: async () => {
        throw Error('indisponible');
      },
    },
  ]);
  assert.equal(result[0]?.quotes[0]?.median, 20);
  assert.deepEqual(result[1]?.quotes, []);
  assert.equal(result[2]?.unavailable, true);
});

import { parseListings } from '../providers/ebayParse.ts';
test('rejette une conversion même affichée en euros', () => {
  assert.deepEqual(
    parseListings(
      [{ itemId: '1', title: 'Pikachu FR 12/100', price: { currency: 'EUR', value: '10', convertedFromCurrency: 'USD' } }],
      { name: 'Pikachu', localId: '12' },
      false,
    ),
    [],
  );
});
