import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, startFakes, startApp, type FakeState } from './helpers.ts';
import { detectDeals } from '../services/deals.ts';
import { parseListings } from '../providers/ebayParse.ts';

const title = 'Dracaufeu ex 199/165 FR NM';
const listings: FakeState['listings'] = [85, 100, 100, 100, 100, 100].map((p) => [title, p]);
test('médiane hors candidat, historique vendeur, ambiguïtés et effectif', () => {
  const items = listings.map(([title, p], i) => ({ title, itemId: String(i), price: { value: String(p), currency: 'EUR' } }));
  const parse = () => parseListings(items, { name: 'Dracaufeu-ex', localId: '199' }, false);
  assert.equal(detectDeals(parse(), 165).length, 1);
  assert.equal(detectDeals(parse().slice(1), 165).length, 0);
  for (const suffix of [' ?', ' PSA 10 potentiel', ' LP', ' 201/165', ' reverse']) {
    items[0]!.title = title + suffix;
    assert.equal(detectDeals(parse(), 165).length, 0);
  }
  items[0]!.title = title;
  Object.assign(items[0]!, { seller: { feedbackScore: 0 } });
  assert.equal(detectDeals(parse(), 165).length, 0);
});
test('annonces eBay, filtres, expiration et disparition', async (t) => {
  const state: FakeState = { ebayMode: 'ok', ebayCalls: 0, aspectSeen: [], listings };
  const fake = await startFakes(state);
  t.after(fake.close);
  const app = await startApp(fake.base);
  t.after(app.close);
  await app.ctx.catalog.run();
  const card = (await app.ctx.repos.cards.get('sv03.5-199'))!;
  await app.ctx.priceRefresh.refreshCard(card);
  const get = (q = '') => client(app.base)('GET', '/api/deals' + q);
  assert.equal((await get('?max=85&segment=raw_nm&set=sv03.5')).body.items[0].median, 100);
  for (const q of ['max=84', 'discount=16', 'segment=graded_9', 'rarity=Rare']) assert.deepEqual((await get('?' + q)).body.items, []);
  assert.equal((await get('?discount=-1')).status, 400);
  const first = (await get()).body.items[0];
  assert.equal(first.confidence.factors.length, 6);
  assert.equal(first.confidence.factors[0].label, '5 offres retenues');
  assert.equal(first.evidence, undefined);
  const detail = await client(app.base)('GET', '/api/cards/' + card.id);
  assert.equal(detail.body.segments.raw_nm.confidence.factors.length, 6);
  await app.ctx.db
    .updateTable('deals')
    .set({ captured_at: new Date(Date.now() - 86400000).toISOString() })
    .execute();
  assert.deepEqual((await get()).body.items, []);
  state.listings = [];
  await app.ctx.priceRefresh.refreshCard(card);
  assert.deepEqual(await app.ctx.db.selectFrom('deals').selectAll().execute(), []);
});
