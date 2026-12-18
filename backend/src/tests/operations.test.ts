import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, startFakes, startApp } from './helpers.ts';
test('administration privée et fermée par défaut', async (t) => {
  const fake = await startFakes({
    ebayMode: 'ok',
    ebayCalls: 0,
    aspectSeen: [],
    listings: [80, 100, 100, 100, 100, 100].map((n) => ['Dracaufeu ex 199/165 FR NM', n]),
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
