import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fifo, type Trade } from '../services/fifo.ts';
import { client, startApp, startFakes } from './helpers.ts';
const buy: Trade = { day: '2025-01-02', kind: 'buy', card_id: 'sv03.5-199', segment: 'raw', unit: 1000, fees: 1, quantity: 2 };
const sale: Trade = { ...buy, kind: 'sell', unit: 1500, quantity: 1, fees: 100 };
test('FIFO conserve les centimes et distingue les états', () => {
  const r = fifo([buy, { ...buy, unit: 2000 }, sale, sale]);
  assert.equal(r.invested, 4001);
  assert.equal(r.profit, 799);
  assert.throws(() => fifo([buy, { ...sale, segment: 'raw_nm' }]));
});
test('journal isolé, annulation et vente antidatée atomiques', async (t) => {
  const fake = await startFakes({ ebayMode: 'ok', ebayCalls: 0, aspectSeen: [] });
  t.after(fake.close);
  const app = await startApp(fake.base);
  t.after(app.close);
  await app.ctx.catalog.run();
  const a = client(app.base),
    p = '/api/me/trades';
  assert.equal((await a('GET', p)).status, 401);
  await a('POST', '/api/auth/register', { email: 'a@example.fr', displayName: 'Alice', password: 'motdepasse-1' });
  const id = (await a('POST', p, buy)).body.items[0].id;
  assert.equal((await a('POST', p, { ...sale, day: '2025-01-01' })).status, 409);
  assert.equal((await a('POST', p, sale)).body.profit, 399);
  assert.equal((await a('DELETE', p + '/' + id)).status, 409);
  assert.equal((await a('GET', p)).body.items.length, 2);
});
