import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, startApp, startFakes, type FakeState } from './helpers.ts';
import { confirmed } from '../services/verification.ts';

test('la disponibilité doit être explicite et la date de fin future', () => {
  const now = Date.now();
  const end = new Date(now + 10000).toISOString();
  const inStock = [{ estimatedAvailabilityStatus: 'IN_STOCK' }];
  assert.equal(confirmed({ estimatedAvailabilities: inStock, itemEndDate: end }, now), true);
  assert.equal(confirmed({ estimatedAvailabilities: inStock, itemEndDate: end }, now + 11000), false);
  assert.equal(confirmed({ estimatedAvailabilities: [], itemEndDate: end }, now), false);
  assert.equal(confirmed({ estimatedAvailabilities: [{ estimatedAvailabilityStatus: 'IN_STOCK', estimatedAvailableQuantity: 0 }], itemEndDate: end }, now), false);
  assert.equal(confirmed({ estimatedAvailabilities: [{ estimatedAvailabilityStatus: 'OUT_OF_STOCK' }] }, now), false);
});
test('relecture eBay avant notification, refus fermé, reprise et déduplication', async (t) => {
  const state: FakeState = { ebayMode: 'ok', ebayCalls: 0, aspectSeen: [], listings: [80, 100, 100, 100, 100, 100].map((n) => ['Dracaufeu ex 199/165 FR NM', n]) };
  const fake = await startFakes(state);
  t.after(fake.close);
  const app = await startApp(fake.base, { EBAY_DELIVERY_ZIP: '69001' });
  t.after(app.close);
  await app.ctx.catalog.run();
  const call = client(app.base);
  const card = (await app.ctx.repos.cards.get('sv03.5-199'))!;
  await call('POST', '/api/auth/register', { email: 'watch@example.fr', displayName: 'Test', password: 'motdepasse-1' });
  const refresh = () => app.ctx.priceRefresh.refreshCard(card);
  const alerts = async () => (await call('GET', '/api/me/alerts')).body.items;
  const deals = async () => (await call('GET', '/api/deals')).body.items;
  await refresh();
  assert.equal(state.itemCalls ?? 0, 0);
  await call('PUT', '/api/me/watchlist/' + card.id, { segment: 'raw_nm' });
  for (const mode of ['gone', 'expired', 'changed', 'foreign', 'sold', 'uncertain', 'error'] as const) {
    state.detail = mode;
    await refresh();
    assert.equal((await alerts()).length, 0, mode);
    assert.equal((await deals()).length, 0, mode);
  }
  state.detail = 'ok';
  await refresh();
  assert.equal((await alerts()).length, 1);
  const deal = (await deals())[0];
  assert.ok(deal.verified_at);
  assert.equal(deal.shipping, 4.5);
  assert.equal(deal.delivery_zip, '69001');
  const calls = state.itemCalls;
  await refresh();
  assert.equal(state.itemCalls, calls);
  assert.equal((await alerts()).length, 1);
});
