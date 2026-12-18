import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, startFakes, startApp } from './helpers.ts';
test('administration privée et fermée par défaut', async (t) => {
  const fake = await startFakes({
    ebayMode: 'ok',
    ebayCalls: 0,
    aspectSeen: [],
    listings: [80, 100, 100, 100, 100, 100, 100].map((n,i) => [i===6?'Dracaufeu ex 199/165 FR':'Dracaufeu ex 199/165 FR NM', n]),
  });
  t.after(fake.close);
  const app = await startApp(fake.base);
  t.after(app.close);
  const call = client(app.base);
  assert.equal((await call('GET', '/api/admin')).status, 401);
  await call('POST', '/api/auth/register', { email: 'admin@example.fr', displayName: 'Alice', password: 'motdepasse-1' });
  assert.equal((await call('GET', '/api/admin')).status, 403);
  assert.equal((await call('GET', '/api/admin/audit')).status, 403);
  app.ctx.config.ADMIN_USER_IDS.push(1);
  await app.ctx.catalog.run();
  const card = (await app.ctx.repos.cards.get('sv03.5-199'))!;
  await app.ctx.priceRefresh.refreshCard(card);
  app.ctx.view.invalidate();
  const sets = (await call('GET', '/api/market/extensions')).body;
  assert.equal(sets[0].priced, 1);
  assert.equal(sets[0].week.change, null);
  assert.equal(sets[0].median, 100);
  const { key } = (await call('GET', '/api/admin/audit')).body.pending[0];
  assert.equal((await call('POST', '/api/admin/audit', { key, verdict: 'identity' })).status, 204);
  assert.equal((await call('GET', '/api/deals')).body.items.length, 0);
  await app.ctx.priceRefresh.refreshCard(card);
  assert.equal((await call('GET', '/api/deals')).body.items.length, 0);
  assert.equal((await call('GET', '/api/admin')).body.cadence.covered, 0);
});

test('suivi prospectif sans anticipation, réécriture ou démo', async (t) => {
  const fake = await startFakes({
    ebayMode: 'ok',
    ebayCalls: 0,
    aspectSeen: [],
    listings: [80, 100, 100, 100, 100, 100, 100].map((n,i) => [i===6?'Dracaufeu ex 199/165 FR':'Dracaufeu ex 199/165 FR NM', n]),
  });
  t.after(fake.close);
  const app = await startApp(fake.base);
  t.after(app.close);
  const { repos, priceRefresh, catalog, view } = app.ctx;
  await catalog.run();
  const card = (await repos.cards.get('sv03.5-199'))!;
  await priceRefresh.refreshCard(card);
  const { selection, outcomes } = await import('../services/outcomes.ts');
  const rows = await view.rows();
  assert.deepEqual(selection(rows.map((r) => ({ ...r, price: r.price ? { ...r.price, langMethod: 'demo' } : null }))), []);
  const picks = selection(rows);
  assert.equal(picks.length, 3);
  const now = Date.now();
  const due = new Date(now - 5000).toISOString();
  await repos.market.record(picks.map((r) => (r.horizon === 30 ? { ...r, due, deadline: new Date(now + 60000).toISOString(), baseline: 80 } : r)));
  await repos.market.record(picks);
  await priceRefresh.refreshCard(card);
  const data = (await client(app.base)('GET', '/api/market/results')).body;
  assert.equal(data[0].median, 0.25);
  assert.equal(data[1].pending, 1);
  assert.equal(outcomes(await repos.market.results(), new Date(now + 100 * 86400000).toISOString())[2]!.missed, 1);
});
