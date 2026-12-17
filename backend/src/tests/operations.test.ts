import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, startFakes, startApp } from './helpers.ts';
test('administration privée et fermée par défaut', async (t) => {
  const fake = await startFakes({ ebayMode: 'ok', ebayCalls: 0, aspectSeen: [] });
  t.after(fake.close);
  const app = await startApp(fake.base);
  t.after(app.close);
  const call = client(app.base);
  assert.equal((await call('GET', '/api/admin')).status, 401);
  await call('POST', '/api/auth/register', { email: 'admin@example.fr', displayName: 'Alice', password: 'motdepasse-1' });
  assert.equal((await call('GET', '/api/admin')).status, 403);
  app.ctx.config.ADMIN_USER_IDS.push(1);
  assert.equal((await call('GET', '/api/admin')).body.cadence.covered, 0);
});
