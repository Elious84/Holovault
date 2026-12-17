import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confidence } from '../services/confidence.ts';

const data = { volume: 20, identified: 20, sellers: 20, spread: 0, days: 30 };
test('confiance expliquée, fraîcheur dynamique et preuves manquantes', () => {
  const now = Date.now(),
    at = new Date(now).toISOString();
  const best = confidence(JSON.stringify(data), at, now)!;
  assert.equal(best.score, 100);
  assert.equal(best.factors.length, 6);
  assert.equal(confidence(JSON.stringify(data), at, now + 21600000)?.score, 90);
  assert.equal(confidence(JSON.stringify({ ...data, sellers: 0, identified: 0, days: 0, spread: 1 }), at, now)?.score, 35);
  assert.equal(confidence(null, at, now), null);
  assert.equal(confidence('invalid', at, now), null);
  assert.equal(confidence(JSON.stringify({ ...data, volume: 0 }), at, now), null);
});
