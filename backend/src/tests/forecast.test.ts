import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forecast, type Obs } from '../services/forecast.ts';
import { computeMarketIndex, indexChange } from '../services/marketIndex.ts';
import { scoreCard } from '../services/scoring.ts';

const DAY = 864e5;
const NOW = Date.parse('2026-12-15T12:00:00Z');

/** Série déterministe : tendance quotidienne + bruit pseudo-aléatoire reproductible */
function series(days: number, start: number, drift: number, noise: number): Obs[] {
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return Array.from({ length: days }, (_, i) => ({ t: NOW - (days - 1 - i) * DAY, v: start * Math.exp(drift * i + noise * rnd()), offers: 10 }));
}

test('prévision : refuse de prévoir sans historique suffisant', () => {
  const r = forecast(series(5, 100, 0, 0.01), 0, 0, NOW);
  assert.equal(r.status, 'insufficient');
  assert.match(r.reason ?? '', /Données insuffisantes/);
  assert.ok(
    r.horizons.every((h) => !h.available && h.median === undefined),
    'aucun chiffre inventé',
  );
});

test('prévision : horizons disponibles selon la durée d’historique', () => {
  const r = forecast(series(40, 100, 0, 0.02), 0, 0, NOW);
  assert.equal(r.status, 'ok');
  assert.deepEqual(
    r.horizons.map((h) => h.available),
    [true, true, false],
  );
});

test('prévision : suit une tendance haussière, fourchette ordonnée', () => {
  const r = forecast(series(120, 100, 0.004, 0.02), 0, 0, NOW);
  assert.equal(r.status, 'ok');
  for (const h of r.horizons) {
    assert.ok(h.available);
    assert.ok((h.low as number) < (h.median as number) && (h.median as number) < (h.high as number));
    assert.ok((h.changeMedian as number) > 0, `hausse attendue à ${h.days} j`);
  }
  const h90 = r.horizons[2]!;
  assert.ok((h90.changeMedian as number) < Math.exp(0.004 * 90) - 1, 'tendance amortie, pas prolongée telle quelle');
  assert.ok(r.backtest && r.backtest.tests >= 2);
  assert.ok(r.confidence && r.confidence.score >= 0 && r.confidence.score <= 100);
});

test('prévision : pas de prévision sur un relevé périmé', () => {
  const old = series(60, 100, 0, 0.02).map((o) => ({ ...o, t: o.t - 30 * DAY }));
  assert.equal(forecast(old, 0, 0, NOW).status, 'insufficient');
});

test('indice de marché chaîné : l’entrée d’une carte chère ne crée pas de hausse', () => {
  const rows = [
    { card_id: 'a', day: '2026-12-01', median: 10 },
    { card_id: 'a', day: '2026-12-02', median: 11 },
    { card_id: 'b', day: '2026-12-02', median: 1000 },
    { card_id: 'a', day: '2026-12-03', median: 11 },
    { card_id: 'b', day: '2026-12-03', median: 1000 },
  ];
  const idx = computeMarketIndex(rows);
  assert.equal(idx.length, 3);
  assert.equal(idx[1]!.index_value, 110);
  assert.equal(idx[2]!.index_value, 110, 'la carte b ajoutée le 02 ne fait pas bondir l’indice');
  assert.equal(idx[2]!.total_value, 1011);
  assert.equal(indexChange(idx, 1), 0);
  assert.equal(indexChange(idx, 30), null, 'pas de variation sur 30 j avec 3 jours d’historique');
});

test('score : pas de score sans prix français', () => {
  const r = scoreCard({
    name: 'Dracaufeu-ex',
    category: 'Pokémon',
    rarity: 'Illustration spéciale rare',
    releaseDate: '2023-09-22',
    median: null,
    offers: 0,
    p25: null,
    p75: null,
    change7d: null,
    change30d: null,
  });
  assert.equal(r.score, null);
  assert.equal(r.signal, 'unpriced');
});

test('score : surchauffe détectée', () => {
  const r = scoreCard(
    {
      name: 'Dracaufeu-ex',
      category: 'Pokémon',
      rarity: 'Illustration spéciale rare',
      releaseDate: '2023-09-22',
      median: 300,
      offers: 20,
      p25: 280,
      p75: 320,
      change7d: 0.5,
      change30d: 0.6,
    },
    NOW,
  );
  assert.equal(r.signal, 'hot');
  assert.ok(r.reasons.some((x) => /très demandé/.test(x)));
});

test('Achat fort exige les quatre conditions même avec une note élevée', () => {
  const c = {
    name: 'Dracaufeu-ex',
    category: 'Pokémon',
    rarity: 'Illustration spéciale rare',
    releaseDate: '2025-06-01',
    median: 100,
    offers: 15,
    p25: 98,
    p75: 102,
    change7d: 0.01,
    change30d: 0.19,
    confidence: 80,
    capturedAt: new Date(NOW - DAY + 1).toISOString(),
  };
  assert.equal(scoreCard(c, NOW).signal, 'strong');
  for (const patch of [
    { offers: 14 },
    { confidence: 79 },
    { confidence: null },
    { capturedAt: new Date(NOW - DAY).toISOString() },
    { capturedAt: new Date(NOW + 1).toISOString() },
    { change30d: null },
  ]) {
    const result = scoreCard({ ...c, ...patch }, NOW);
    assert.notEqual(result.signal, 'strong');
    assert.ok(result.warnings.length);
  }
  assert.equal(scoreCard({ ...c, change7d: 0.6 }, NOW).signal, 'hot');
});
