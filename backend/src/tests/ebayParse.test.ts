import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildQuery, gradeOf, isExcluded, isRelevant, languageOf, parseListings, priceStats, segmentsOf, type EbayItemSummary } from '../providers/ebayParse.ts';

const dracaufeu = { name: 'Dracaufeu-ex', localId: '199', setTotal: 165 };
const item = (title: string, price: number, extra: Partial<EbayItemSummary> = {}): EbayItemSummary => ({
  itemId: `id-${title}-${price}`,
  title,
  price: { value: String(price), currency: 'EUR' },
  itemLocation: { country: 'FR' },
  buyingOptions: ['FIXED_PRICE'],
  conditionId: '4000',
  ...extra,
});

test('pertinence : nom, mécanique et numéro de la carte', () => {
  assert.equal(isRelevant('Carte Pokémon Dracaufeu ex 199/165 151 FR', dracaufeu), true);
  assert.equal(isRelevant('Dracaufeu-EX 199/165 Ecarlate et Violet 151 VF', dracaufeu), true);
  assert.equal(isRelevant('Dracaufeu ex 006/165 151 FR', dracaufeu), false, 'autre numéro');
  assert.equal(isRelevant('Dracaufeu 199/165 FR', dracaufeu), false, 'mécanique ex absente');
  assert.equal(isRelevant('Tortank ex 200/165 FR', dracaufeu), false, 'autre Pokémon');
  const base = { name: 'Dracaufeu', localId: '4', setTotal: 102 };
  assert.equal(isRelevant('Dracaufeu 4/102 Set de Base FR', base), true);
  assert.equal(isRelevant('Dracaufeu ex 4/102 FR', base), false, 'carte « ex » différente');
  assert.equal(isRelevant('Dracaufeu holo 004/102 wizards', base), true, 'zéros initiaux');
});

test('langue : les annonces étrangères sont écartées', () => {
  assert.equal(languageOf('Dracaufeu ex 199/165 japonaise'), 'foreign');
  assert.equal(languageOf('Charizard ex 199/165 English'), 'foreign');
  assert.equal(languageOf('Dracaufeu ex 199/165 VF neuve'), 'fr');
  assert.equal(languageOf('Carte de collection Dracaufeu en très bon état'), 'unknown', '« de » et « en » ne sont pas des langues');
});

test('exclusions : lots, proxies, boosters…', () => {
  assert.equal(isExcluded('Lot de 10 cartes Pokémon dont Dracaufeu'), true);
  assert.equal(isExcluded('Dracaufeu ex proxy custom'), true);
  assert.equal(isExcluded('Booster 151 scellé'), true);
  assert.equal(isExcluded('Dracaufeu ex 199/165 FR NM'), false);
});

test('grades et états', () => {
  assert.deepEqual(gradeOf('Dracaufeu ex 199/165 PCA 10 FR'), { graded: true, label: 'PCA 10', value: 10 });
  assert.equal(gradeOf('Dracaufeu PSA 9 FR').value, 9);
  assert.equal(gradeOf('Dracaufeu FR', '2750').graded, true);
  assert.deepEqual(segmentsOf('Dracaufeu ex 199/165 FR PSA 10').all, ['graded_10']);
  assert.deepEqual(segmentsOf('Dracaufeu ex 199/165 FR CGC 9.5').all, ['graded_9']);
  assert.deepEqual(segmentsOf('Dracaufeu ex 199/165 FR BGS 8').all, ['graded_other']);
  assert.deepEqual(segmentsOf('Dracaufeu ex 199/165 FR near mint').all, ['raw_nm']);
  assert.deepEqual(segmentsOf('Dracaufeu ex 199/165 FR').all, ['raw']);
});

test('parseListings : marché français uniquement', () => {
  const items = [
    item('Dracaufeu ex 199/165 FR', 300),
    item('Dracaufeu ex 199/165 FR NM', 320),
    item('Dracaufeu ex 199/165 japonaise', 150),
    item('Dracaufeu ex 199/165 FR', 280, { itemLocation: { country: 'DE' } }),
    item('Dracaufeu ex 199/165 FR', 290, { price: { value: '290', currency: 'USD' } }),
    item('Dracaufeu ex 199/165 FR', 310, { buyingOptions: ['AUCTION'] }),
    item('Dracaufeu ex 199/165 PCA 10 VF', 900, { conditionId: '2750' }),
    item('Dracaufeu ex 199/165', 305),
  ];
  const withAspect = parseListings(items, dracaufeu, true);
  assert.deepEqual(
    withAspect.map((l) => l.price).sort((a, b) => a - b),
    [300, 305, 320, 900],
  );
  const titleOnly = parseListings(items, dracaufeu, false);
  assert.deepEqual(
    titleOnly.map((l) => l.price).sort((a, b) => a - b),
    [300, 320, 900],
    'sans filtre eBay, le titre doit annoncer le français',
  );
  assert.equal(withAspect.find((l) => l.price === 900)?.segment, 'graded_10');
});

test('statistiques robustes', () => {
  const s = priceStats([10, 11, 12, 12, 13, 14, 400]);
  assert.equal(s.offers, 6, 'valeur aberrante écartée');
  assert.equal(s.price_max, 14);
  assert.equal(s.price_median, 12);
  assert.deepEqual(priceStats([]), { offers: 0, price_min: null, price_p25: null, price_median: null, price_mean: null, price_p75: null, price_max: null });
});

test('requête de recherche', () => {
  assert.equal(buildQuery(dracaufeu), 'pokemon Dracaufeu ex 199');
  assert.equal(buildQuery({ name: 'Pikachu', localId: '025' }), 'pokemon Pikachu 25');
});

test('variantes régionales, préventes et défauts incompatibles avec NM', () => {
  const q = { name: 'Miaouss', localId: '144', setTotal: 128 };
  for (const suffix of ['d’Alola', 'de Galar', 'de Hisui', 'de Paldea', 'V', 'ex', '🇯🇵', 'précommande', 'pré-vente', 'coin blanc', 'défauts', '2 cartes']) {
    assert.equal(parseListings([item('Miaouss 144/128 NM FR ' + suffix, 12)], q, true).length, 0, suffix);
  }
  assert.equal(isRelevant('Miaouss d’Alola 139/128 FR NM', { ...q, name: "Miaouss d'Alola", localId: '139' }), true);
});

test('la référence complète, l’état et la langue doivent être cohérents', () => {
  for (const title of [
    '199/165 FR contrefaçon',
    '199/165 FR lot de deux',
    '199/165 FR + 2 cartes',
    '199/165 FR / EN',
    '199/165 FR grade 9',
    '199/165 FR PSA',
    '199/165 FR NM non gradée PSA 9',
    '199/165 FR proxie',
    '199/165 FR version chinoise',
    '199/165 FR 200/165',
    '199 FR',
    '199/9999 FR',
  ]) {
    assert.equal(parseListings([item('Dracaufeu ex ' + title, 50)], dracaufeu, true).length, 0, title);
  }
  assert.equal(parseListings([item('Dracaufeu ex 199/165 FR', 50, { seller: { feedbackScore: 0 } })], dracaufeu, true).length, 0);
});
