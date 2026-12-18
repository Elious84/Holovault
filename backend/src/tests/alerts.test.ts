import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, startFakes, startApp, type FakeState } from './helpers.ts';
import { crossing } from '../services/alerts.ts';

test('les périodes sans cote ne réarment pas une alerte', () => {
  assert.equal(crossing(100, null, true), true);
  assert.equal(crossing(100, 101, true), false);
  assert.equal(crossing(100, 100, false), true);
});
test('alertes privées, franchissements, annonce unique et lecture', async (t) => {
  const state: FakeState = { ebayMode: 'ok', ebayCalls: 0, aspectSeen: [] };
  const fake = await startFakes(state);
  t.after(fake.close);
  const app = await startApp(fake.base);
  t.after(app.close);
  await app.ctx.catalog.run();
  const card = (await app.ctx.repos.cards.get('sv03.5-199'))!;
  const alice = client(app.base),
    bob = client(app.base);
  const path = '/api/me/alerts';
  assert.equal((await alice('GET', path)).status, 401);
  for (const [user, call] of [
    ['alice', alice],
    ['bob', bob],
  ] as const)
    await call('POST', '/api/auth/register', { email: user + '@example.fr', displayName: user, password: 'motdepasse-1' });
  await alice('PUT', '/api/me/watchlist/' + card.id, { segment: 'raw_nm', alertBelow: 100 });
  const refresh = async (p: number) => {
    state.listings = [85, p, p, p, p, p].map((n) => ['Dracaufeu ex 199/165 FR NM', n]);
    await app.ctx.priceRefresh.refreshCard(card);
  };
  await refresh(120);
  await refresh(100);
  await refresh(100);
  const read = async () => (await alice('GET', path)).body;
  assert.equal((await read()).items.length, 2);
  assert.deepEqual((await bob('GET', path)).body.items, []);
  await alice('PATCH', path, { read: true });
  assert.equal((await read()).unread, 0);
  await refresh(120);
  await refresh(99);
  assert.equal((await read()).unread, 1);
  assert.equal((await read()).items.length, 3);
  assert.equal((await alice('PATCH', path, { email: true })).status, 400);
});

test('email sur activation, premier relevé inclus puis désactivation', async (t) => {
  const fake = await startFakes({ ebayMode: 'ok', ebayCalls: 0, aspectSeen: [] });
  t.after(fake.close);
  const app = await startApp(fake.base, { SMTP_HOST: 'smtp.invalid', SMTP_FROM: 'alert@example.fr' });
  t.after(app.close);
  const call = client(app.base);
  await call('POST', '/api/auth/register', { email: 'user@example.fr', displayName: 'Alice', password: 'motdepasse-1' });
  await app.ctx.catalog.run();
  const card = (await app.ctx.repos.cards.get('sv03.5-199'))!;
  await call('PUT', '/api/me/watchlist/' + card.id, { alertBelow: 310 });
  const settings = (email: boolean) => call('PATCH', '/api/me/alerts', { email });
  assert.equal((await settings(true)).status, 200);
  const messages: string[] = [];
  const { createPriceRefresh } = await import('../services/priceRefresh.ts');
  const refresh = createPriceRefresh({
    ...app.ctx.repos,
    ebay: app.ctx.ebay,
    config: app.ctx.config,
    mailer: async (to, text) => {
      messages.push(to + ' ' + text);
    },
  });
  await refresh.refreshCard(card);
  await refresh.refreshCard(card);
  assert.equal(messages.length, 1);
  assert.match(messages[0]!, /user@example.fr.*Dracaufeu/);
  assert.equal((await settings(false)).status, 200);
  await call('PUT', '/api/me/watchlist/' + card.id, { alertBelow: 320 });
  await refresh.refreshCard(card);
  assert.equal(messages.length, 1);
  assert.equal((await call('GET', '/api/me/alerts')).body.unread, 2);
});

test('radars privés, sans rétroactivité, contrôle et dédoublonnage', async (t) => {
  const state: FakeState = { ebayMode: 'ok', ebayCalls: 0, aspectSeen: [], listings: [80, 100, 100, 100, 100, 100].map((n) => ['Dracaufeu ex 199/165 FR NM', n]) };
  const fake = await startFakes(state);
  t.after(fake.close);
  const app = await startApp(fake.base);
  t.after(app.close);
  await app.ctx.catalog.run();
  const card = (await app.ctx.repos.cards.get('sv03.5-199'))!;
  const a = client(app.base),
    b = client(app.base),
    p = '/api/me/radar';
  for (const [call, name] of [
    [a, 'Alice'],
    [b, 'Bobby'],
  ] as const)
    await call('POST', '/api/auth/register', { email: name + '@example.fr', displayName: name, password: 'motdepasse-1' });
  assert.equal((await a('POST', p, { discount: 10 })).status, 400);
  await a('POST', p, { set: card.set_id, max: 80 });
  const id = (await a('GET', p)).body[0].id;
  await b('DELETE', p + '/' + id);
  assert.deepEqual((await b('GET', p)).body, []);
  await app.ctx.priceRefresh.refreshCard(card);
  await b('POST', p, {});
  await app.ctx.priceRefresh.refreshCard(card);
  assert.equal((await a('GET', '/api/me/alerts')).body.items.length, 1);
  assert.equal((await b('GET', '/api/me/alerts')).body.items.length, 0);
  await a('DELETE', p + '/' + id);
  assert.deepEqual((await a('GET', p)).body, []);
});

test('push privé, destinations contrôlées, reprise et expiration', async (t) => {
  const fake = await startFakes({ ebayMode: 'ok', ebayCalls: 0, aspectSeen: [] });
  t.after(fake.close);
  const app = await startApp(fake.base, { VAPID_EMAIL: 'test@example.fr', VAPID_PRIVATE_KEY: 'test', VAPID_PUBLIC_KEY: 'test' });
  t.after(app.close);
  const call = client(app.base),
    p = '/api/me/push';
  assert.equal((await call('GET', p)).status, 401);
  await call('POST', '/api/auth/register', { email: 'alice@example.fr', displayName: 'Alice', password: 'motdepasse-1' });
  const endpoint = 'https://web.push.apple.com/test',
    keys = { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) };
  assert.equal((await call('POST', p, { endpoint: 'https://example.fr/test', keys })).status, 400);
  assert.equal((await call('POST', p, { endpoint, keys })).status, 204);
  const repo = app.ctx.repos.push;
  assert.equal((await repo.claim()).length, 0);
  await repo.mark(1, endpoint);
  const { flushPush } = await import('../services/push.ts');
  for (const statusCode of [503, 410])
    await flushPush(repo, {
      publicKey: '',
      send: async () => {
        throw { statusCode };
      },
    });
  await repo.mark(1, endpoint);
  assert.equal((await repo.claim()).length, 0);
});
