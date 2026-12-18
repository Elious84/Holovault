import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { client, startApp, startFakes, type FakeState } from './helpers.ts';

const state: FakeState = { ebayMode: 'ok', ebayCalls: 0, aspectSeen: [] };
let fakes: Awaited<ReturnType<typeof startFakes>>;
let app: Awaited<ReturnType<typeof startApp>>;

before(async () => {
  fakes = await startFakes(state);
  app = await startApp(fakes.base);
});
after(async () => {
  await app.close();
  await fakes.close();
});

test('catalogue FR synchronisé depuis TCGdex', async () => {
  const r = await app.ctx.catalog.run();
  assert.equal(r.universe, 2);
  const card = await app.ctx.repos.cards.get('sv03.5-199');
  assert.equal(card?.name, 'Dracaufeu-ex');
  assert.equal(card?.lang, 'fr');
  assert.equal(card?.image_base, 'https://assets.tcgdex.net/fr/sv/sv03.5/199');
});

test('cycle de marché : prix eBay.fr filtrés (FR, non gradé / gradé), quota compté', async () => {
  const r = await app.ctx.priceRefresh.runCycle();
  assert.equal(r.status, 'ok');
  assert.ok(
    state.aspectSeen.some((a) => a.includes('Langue:{Français}')),
    'filtre de langue eBay appliqué après détection',
  );
  const latest = await app.ctx.repos.prices.latestFor('sv03.5-199');
  const raw = latest.find((p) => p.segment === 'raw');
  assert.equal(raw?.offers, 3, 'japonaise, lot et gradée exclues du non gradé');
  assert.equal(raw?.price_median, 310);
  assert.equal(raw?.price_min, 300);
  assert.equal(raw?.price_max, 320);
  assert.equal(latest.find((p) => p.segment === 'graded_10')?.price_median, 900);
  assert.equal(latest.find((p) => p.segment === 'raw_nm')?.offers, 1);
  const tortank = await app.ctx.repos.prices.latestFor('sv03.5-200');
  assert.equal(tortank.find((p) => p.segment === 'raw')?.offers, 0, "absence d'annonce enregistrée, pas de prix inventé");
  assert.equal(tortank.find((p) => p.segment === 'raw')?.price_median, null);
  const usage = await app.ctx.repos.providers.usageToday('ebay_fr');
  assert.equal(usage.calls, state.ebayCalls, 'chaque appel eBay est compté');
});

test('API publique : liste, fiche, historique, prévision, marché', async () => {
  app.ctx.view.invalidate();
  const call = client(app.base);
  const list = await call('GET', '/api/cards?priced=1');
  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);
  assert.equal(list.body.items[0].price.median, 310);
  const detail = await call('GET', '/api/cards/sv03.5-199');
  assert.equal(detail.body.card.number, '199/165');
  assert.equal(detail.body.segments.graded_10.median, 900);
  assert.equal(detail.body.priceSources[0].id, 'ebay_fr');
  assert.equal(detail.body.priceSources[0].quotes.find((p: { segment: string }) => p.segment === 'raw').capturedAt, detail.body.segments.raw.capturedAt);
  assert.equal((await call('GET', '/api/opportunities?offers=3')).body.top[0].card.id, 'sv03.5-199');
  assert.equal((await call('GET', '/api/opportunities?offers=-1')).status, 400);
  const cmp = await call('GET', '/api/compare?ids=sv03.5-199,sv03.5-200');
  assert.equal(cmp.body.series[0].segments.raw_nm.median, 320);
  assert.equal(cmp.body.series[1].segments.graded_10, null);
  assert.ok(detail.body.listings.length >= 3);
  assert.match(detail.body.sources.prices, /eBay\.fr/);
  const hist = await call('GET', '/api/cards/sv03.5-199/history?period=30d');
  assert.equal(hist.body.points.length, 1);
  const fc = await call('GET', '/api/cards/sv03.5-199/forecast');
  assert.equal(fc.body.status, 'insufficient', 'un seul relevé : pas de prévision');
  const ov = await call('GET', '/api/market/overview');
  assert.equal(ov.body.indicators.totalValue, 310);
  assert.equal(ov.body.indicators.change['7d'], null);
  const bad = await call('GET', '/api/cards?limit=99999');
  assert.equal(bad.status, 400);
  assert.equal((await call('GET', '/api/cards/inconnue-1')).status, 404);
});

test('comptes : inscription, session, isolation des collections, CSRF', async () => {
  const alice = client(app.base);
  const bob = client(app.base);
  const reg = await alice('POST', '/api/auth/register', { email: 'Alice@Example.fr', password: 'motdepasse-1', displayName: 'Alice' });
  assert.equal(reg.status, 201);
  assert.match(reg.setCookie ?? '', /HttpOnly/i);
  assert.equal(reg.body.user.email, 'alice@example.fr');
  assert.equal(reg.body.user.password_hash, undefined, 'le hash ne sort jamais');
  assert.equal((await alice('POST', '/api/auth/register', { email: 'alice@example.fr', password: 'motdepasse-1', displayName: 'Alice' })).status, 409);
  assert.equal(
    (await bob('POST', '/api/auth/register', { email: 'bob@example.fr', password: 'court', displayName: 'Bob' })).status,
    400,
    'mot de passe trop faible',
  );
  await bob('POST', '/api/auth/register', { email: 'bob@example.fr', password: 'motdepasse-2', displayName: 'Bob' });

  assert.equal((await alice('PUT', '/api/me/watchlist/sv03.5-199', { buyPrice: 250, quantity: 2 })).status, 201);
  const wa = await alice('GET', '/api/me/watchlist');
  assert.equal(wa.body.items.length, 1);
  assert.equal(wa.body.items[0].price_at_add, 310);
  assert.equal(wa.body.items[0].buy_price, 250);
  await app.ctx.db.updateTable('watchlist').set({ added_at: '2020-01-01T00:00:00.000Z' }).where('card_id', '=', 'sv03.5-199').execute();
  const archived = (await alice('GET', '/api/me/watchlist')).body.items[0];
  assert.equal(archived.price_at_add, null);
  assert.equal(archived.buy_price, 250);
  assert.equal((await bob('GET', '/api/me/watchlist')).body.items.length, 0, 'Bob ne voit pas la collection d’Alice');
  assert.equal((await bob('DELETE', '/api/me/watchlist/sv03.5-199')).status, 404, 'Bob ne peut pas la modifier');

  const noHeader = await alice('PUT', '/api/me/watchlist/sv03.5-200', {}, { 'X-HoloVault': '0' });
  assert.equal(noHeader.status, 403, 'requête sans en-tête de sécurité refusée');
  const foreign = await alice('PUT', '/api/me/watchlist/sv03.5-200', {}, { Origin: 'https://evil.example' });
  assert.equal(foreign.status, 403, 'origine étrangère refusée');

  // Carte hors univers : importée depuis le catalogue FR à la demande
  assert.equal((await alice('PUT', '/api/me/watchlist/base1-4', {})).status, 201);
  assert.equal((await app.ctx.repos.cards.get('base1-4'))?.in_universe, 0);

  const anon = client(app.base);
  assert.equal((await anon('GET', '/api/me/watchlist')).status, 401);

  // Déconnexion puis reconnexion : la collection est retrouvée
  await alice('POST', '/api/auth/logout');
  assert.equal((await alice('GET', '/api/me/watchlist')).status, 401);
  assert.equal((await alice('POST', '/api/auth/login', { email: 'alice@example.fr', password: 'mauvais-mdp-1' })).status, 401);
  assert.equal((await alice('POST', '/api/auth/login', { email: 'alice@example.fr', password: 'motdepasse-1' })).status, 200);
  assert.equal((await alice('GET', '/api/me/watchlist')).body.items.length, 2);

  // Changement de mot de passe : les autres sessions sont fermées
  const alice2 = client(app.base);
  await alice2('POST', '/api/auth/login', { email: 'alice@example.fr', password: 'motdepasse-1' });
  assert.equal((await alice('POST', '/api/me/password', { currentPassword: 'motdepasse-1', newPassword: 'nouveau-mdp-9' })).status, 200);
  assert.equal((await alice2('GET', '/api/me/watchlist')).status, 401);
  assert.equal((await alice('GET', '/api/me/watchlist')).status, 200);

  // Suppression du compte : collection supprimée en cascade
  assert.equal((await alice('DELETE', '/api/me', { password: 'nouveau-mdp-9' })).status, 200);
  const left = await app.ctx.db.selectFrom('watchlist').selectAll().execute();
  assert.equal(left.length, 0);
});

test('les cartes suivies sont relevées en priorité', async () => {
  const bob = client(app.base);
  await bob('POST', '/api/auth/login', { email: 'bob@example.fr', password: 'motdepasse-2' });
  await bob('PUT', '/api/me/watchlist/base1-4', {});
  const picked = await app.ctx.repos.cards.pickForPriceRefresh(1, new Date().toISOString());
  assert.equal(picked[0]?.id, 'base1-4');
});

test('API indisponible : derniers prix conservés, coupe-circuit, identifiants refusés', async () => {
  state.ebayMode = 'down';
  await app.ctx.db.updateTable('cards').set({ price_checked_at: null }).execute();
  const r = await app.ctx.priceRefresh.runCycle();
  assert.equal(r.status, 'error');
  const raw = (await app.ctx.repos.prices.latestFor('sv03.5-199')).find((p) => p.segment === 'raw');
  assert.equal(raw?.price_median, 310, 'dernier prix valide conservé');
  const st = await app.ctx.repos.providers.status('ebay_fr');
  assert.ok((st?.consecutive_failures ?? 0) >= 1);

  state.ebayMode = 'unauthorized';
  const ctxNew = await startApp(fakes.base);
  await ctxNew.ctx.catalog.run();
  const r2 = await ctxNew.ctx.priceRefresh.runCycle();
  assert.equal(r2.status, 'error');
  const st2 = await ctxNew.ctx.repos.providers.status('ebay_fr');
  assert.match(st2?.last_error ?? '', /identifiants eBay refusés/);
  assert.ok(st2?.paused_until, 'fournisseur mis en pause');
  assert.deepEqual(await ctxNew.ctx.priceRefresh.runCycle(), { status: 'skipped', reason: 'pause', until: st2?.paused_until });
  await ctxNew.close();
  state.ebayMode = 'ok';
});

test('images : seules les URL officielles TCGdex sont acceptées', async () => {
  const call = client(app.base);
  assert.equal((await call('GET', `/img?u=${encodeURIComponent('https://evil.example/x.png')}`)).status, 400);
  assert.equal((await call('GET', `/img?u=${encodeURIComponent('https://assets.tcgdex.net/fr/sv/sv03.5/199/../../etc')}`)).status, 400);
});

test('sans clés eBay : aucun prix, statut explicite', async () => {
  const noEbay = await startApp(fakes.base, { EBAY_CLIENT_ID: '', EBAY_CLIENT_SECRET: '' });
  assert.deepEqual(await noEbay.ctx.priceRefresh.runCycle(), { status: 'skipped', reason: 'ebay_non_configure' });
  const st = await client(noEbay.base)('GET', '/api/status');
  assert.equal(st.body.ebay.configured, false);
  await noEbay.close();
});

test('fiche jamais relevée : relevé eBay à la demande, sans attendre le cycle', async () => {
  const fresh = await startApp(fakes.base);
  await fresh.ctx.catalog.run();
  const call = client(fresh.base);
  const first = await call('GET', '/api/cards/sv03.5-199');
  assert.equal(first.body.card.price, null);
  assert.equal(first.body.refreshing, true, 'relevé lancé à l’ouverture de la fiche');
  let detail = first;
  for (let i = 0; i < 50 && !detail.body.card.priceCheckedAt; i++) {
    await new Promise((r) => setTimeout(r, 20));
    detail = await call('GET', '/api/cards/sv03.5-199');
  }
  assert.equal(detail.body.card.price?.median, 310);
  assert.equal(detail.body.refreshing, false);
  const again = await call('GET', '/api/cards/sv03.5-199');
  assert.equal(again.body.refreshing, false, 'carte déjà relevée : pas de nouvel appel');
  await fresh.close();
});

test('premier passage : plus de cartes par cycle tant que le quota garde 25 % de réserve', async () => {
  const { backfillForThisCycle } = await import('../services/priceRefresh.ts');
  assert.equal(backfillForThisCycle(1976, 0, 4500, 80), 80);
  assert.equal(backfillForThisCycle(10, 0, 4500, 80), 10, 'limité aux cartes jamais relevées');
  assert.equal(backfillForThisCycle(1976, 3375, 4500, 80), 0, 'réserve de 25 % atteinte');
  assert.equal(backfillForThisCycle(0, 0, 4500, 80), 0);
});

test('historique compacté : un relevé par jour après 30 j, par semaine après 180 j, récents intacts', async () => {
  const db = app.ctx.db;
  const now = Date.parse('2026-12-16T12:00:00Z');
  const base = {
    separated: 1,
    card_id: 'sv03.5-199',
    source: 'ebay_fr',
    segment: 'raw' as const,
    currency: 'EUR',
    offers: 3,
    price_median: 300,
    lang_method: 'aspect',
  };
  await db.deleteFrom('price_snapshots').execute();
  const at = (daysAgo: number, h: number) => new Date(now - daysAgo * 864e5 + h * 3600e3).toISOString();
  const rows = [
    ...[0, 2, 4].map((h) => ({ ...base, captured_at: at(5, h) })), // récent : 3 gardés
    ...[0, 2, 4].map((h) => ({ ...base, captured_at: at(60, h) })), // 60 j : 1 gardé
    ...[0, 2, 4].map((h) => ({ ...base, captured_at: at(61, h) })), // 61 j : 1 gardé
    ...[0, 1, 2].map((d) => ({ ...base, captured_at: at(400 + d, 1) })), // > 180 j, même semaine ou presque
  ];
  await db.insertInto('price_snapshots').values(rows).execute();
  const removed = await app.ctx.repos.prices.compactHistory(now);
  const left = await db.selectFrom('price_snapshots').select('captured_at').orderBy('captured_at').execute();
  assert.equal(left.filter((r) => r.captured_at >= at(30, 0)).length, 3, 'derniers 30 jours intacts');
  assert.equal(left.filter((r) => r.captured_at < at(30, 0) && r.captured_at >= at(180, 0)).length, 2, 'un par jour');
  assert.ok(left.filter((r) => r.captured_at < at(180, 0)).length <= 2, 'au plus un par semaine');
  assert.equal(removed, rows.length - left.length);
});

test('une fiche ancienne est actualisée sans boucler et conserve les deux relevés', async (t) => {
  const a = await startApp(fakes.base);
  t.after(a.close);
  await a.ctx.catalog.run();
  const id = 'sv03.5-199',
    path = '/api/cards/' + id;
  const call = client(a.base);
  const card = (await a.ctx.repos.cards.get(id))!;
  await a.ctx.priceRefresh.refreshCard(card);
  await a.ctx.repos.cards.markChecked(id, 'ok', new Date(Date.now() - 2 * 864e5).toISOString());
  a.ctx.view.invalidate();
  assert.equal((await call('GET', path)).body.refreshing, true);
  for (let i = 0; i < 100 && a.ctx.priceRefresh.isRefreshing(id); i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal((await call('GET', path)).body.refreshing, false);
  assert.equal((await call('GET', path + '/history')).body.points.length, 2);
  assert.equal((await call('GET', path + '/forecast')).body.status, 'insufficient');
});
test('rattrapage des cycles absents dans les limites du budget', async () => {
  const { cardsForThisCycle } = await import('../services/priceRefresh.ts');
  const now = new Date('2026-12-18T06:00:00Z');
  assert.equal(cardsForThisCycle(now, 177, 4500, 15, 120), 120);
  assert.equal(cardsForThisCycle(now, 4500, 4500, 15, 120), 0);
  assert.ok(cardsForThisCycle(now, 1125, 4500, 15, 120) < 45);
});

test('historique, indice et première prévision sur huit jours cotés couvrant quatorze jours', async (t) => {
  const a = await startApp(fakes.base);
  t.after(a.close);
  const { db, catalog, priceRefresh, repos, scheduler } = a.ctx;
  await catalog.run();
  const id = 'sv03.5-199',
    path = '/api/cards/' + id;
  const call = client(a.base);
  await priceRefresh.refreshCard((await repos.cards.get(id))!);
  const { id: _key, ...row } = await db.selectFrom('price_snapshots').selectAll().where('card_id', '=', id).where('segment', '=', 'raw').executeTakeFirstOrThrow();
  const insert = (days: number) =>
    db
      .insertInto('price_snapshots')
      .values({ ...row, captured_at: new Date(Date.parse(row.captured_at) - days * 864e5).toISOString(), price_median: 310 - days })
      .execute();
  for (let i = 2; i <= 12; i += 2) await insert(i);
  const waiting = (await call('GET', path + '/forecast')).body;
  assert.equal(waiting.status, 'insufficient');
  assert.equal(waiting.history.minObservations, 8);
  assert.equal(waiting.history.minSpanDays, 14);
  await insert(14);
  await scheduler.rebuildIndex();
  const result = (await call('GET', path + '/forecast')).body;
  assert.equal(result.status, 'ok');
  assert.deepEqual(
    result.horizons.map((x: { available: boolean }) => x.available),
    [true, false, false],
  );
  assert.ok(result.horizons[0].median > 0);
  assert.equal((await call('GET', path + '/forecast?segment=graded_10')).body.status, 'insufficient');
  assert.equal((await call('GET', path + '/history?period=24h')).body.points.length, 1);
  assert.equal((await call('GET', path + '/history?period=all')).body.points.length, 8);
  const index = (await call('GET', '/api/market/index?period=all')).body.points;
  assert.equal(index.length, 15);
  assert.ok(index.at(-1).index_value > index[0].index_value);
});

test('ancienne cote isolée des séries actives et des statistiques', async (t) => {
  const a = await startApp(fakes.base);
  t.after(a.close);
  await a.ctx.catalog.run();
  const id = 'sv03.5-199';
  await a.ctx.db
    .insertInto('price_snapshots')
    .values({
      card_id: id,
      segment: 'raw',
      price_median: 123,
      offers: 4,
      source: 'ebay_fr',
      currency: 'EUR',
      lang_method: 'aspect',
      captured_at: new Date().toISOString(),
    })
    .execute();
  const get = client(a.base);
  assert.equal((await get('GET', '/api/cards/' + id + '/legacy')).body.points[0].median, 123);
  assert.equal((await get('GET', '/api/cards/' + id + '/history')).body.points.length, 0);
  assert.equal((await a.ctx.repos.prices.dailyMedians('raw', '')).length, 0);
  assert.equal((await a.ctx.repos.prices.snapshotStats()).count, 0);
});

test('même variation à 7 jours sur la fiche, le comparateur et le tableau de bord', async (t) => {
  const a = await startApp(fakes.base);
  t.after(a.close);
  const { catalog, repos, priceRefresh, db } = a.ctx;
  await catalog.run();
  const id = 'sv03.5-199',
    card = (await repos.cards.get(id))!;
  const get = client(a.base);
  for (const [days, price] of [
    [8, 200],
    [4, 250],
    [-1, 900],
  ] as const)
    await db
      .insertInto('price_snapshots')
      .values({
        separated: 1,
        card_id: id,
        segment: 'raw',
        price_median: price,
        offers: 4,
        source: 'ebay_fr',
        currency: 'EUR',
        lang_method: 'aspect',
        captured_at: new Date(Date.now() - days * 864e5).toISOString(),
      })
      .execute();
  await priceRefresh.refreshCard(card);
  const history = (await get('GET', '/api/cards/' + id + '/history?period=7d')).body;
  assert.equal(history.points.length, 2);
  assert.equal(history.change, 310 / 200 - 1);
  const compare = (await get('GET', '/api/compare?ids=' + id + '&period=7d')).body.series[0];
  assert.equal(compare.change, history.change);
  assert.deepEqual(
    compare.points.map((p: { v: number }) => p.v),
    [250, 310],
  );
  assert.equal((await get('GET', '/api/market/overview?movers=7d')).body.movers.up[0].price.change7d, history.change);
  assert.equal((await get('GET', '/api/cards/' + id)).body.segments.raw.change7d, history.change);
});

test('filtres de prix et signaux incompatibles', async () => {
  const get = client(app.base);
  for (const q of ['min=10&max=9', 'min=-1', 'max=1.009', 'signal=unpriced&priced=1', 'signal=unpriced,buy', 'signal=unpriced&min=0', 'signal=autre'])
    assert.equal((await get('GET', '/api/cards?' + q)).status, 400, q);
  assert.equal((await get('GET', '/api/cards?min=0&max=0')).status, 200);
  assert.ok((await get('GET', '/api/cards?priced=0')).body.items.every((c: { price: unknown }) => !c.price));
  const { rarityName } = await import('../services/rarity.ts');
  assert.equal(rarityName('  MAGNIFIQUE  rare '), 'Magnifique');
  assert.equal(rarityName('illustration speciale rare'), 'Illustration spéciale rare');
});

test('état, confiance et comparaison emploient la même cote', async (t) => {
  const a = await startApp(fakes.base);
  t.after(a.close);
  await a.ctx.catalog.run();
  const id = 'sv03.5-199';
  await a.ctx.priceRefresh.refreshCard((await a.ctx.repos.cards.get(id))!);
  const get = client(a.base);
  const rows = (await get('GET', '/api/cards?segment=graded_10&confidence=1')).body;
  assert.equal(rows.total, 1);
  assert.equal(rows.items[0].price.median, 900);
  assert.equal((await get('GET', '/api/compare?ids=' + id + '&segment=graded_10')).body.series[0].points[0].v, 900);
  assert.equal((await get('GET', '/api/cards?segment=raw_nm&max=319')).body.total, 0);
  assert.equal((await get('GET', '/api/cards?confidence=101')).status, 400);
  assert.equal((await get('GET', '/api/cards?confidence=80&signal=unpriced')).status, 400);
});

test('la première ouverture après séparation relance une cote mixte récente une seule fois', async (t) => {
  const a = await startApp(fakes.base);
  t.after(a.close);
  await a.ctx.catalog.run();
  const id = 'sv03.5-199';
  const card = (await a.ctx.repos.cards.get(id))!;
  const { priceRefresh, db, repos } = a.ctx;
  await priceRefresh.refreshCard(card);
  await db.updateTable('price_latest').set({ separated: 0 }).where('card_id', '=', id).where('segment', '=', 'raw').execute();
  const request = await priceRefresh.requestCard((await repos.cards.get(id))!);
  assert.ok(request);
  await request.done;
  assert.ok((await repos.prices.latestFor(id)).some((p) => p.segment === 'raw'));
  assert.equal(await priceRefresh.requestCard((await repos.cards.get(id))!), null);
});
