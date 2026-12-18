// Faux serveurs eBay + TCGdex et application de test (base SQLite en mémoire).
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../config.ts';
import { PGlite } from '@electric-sql/pglite';
import { PostgresDialect } from 'kysely';
import { openDatabase, openWithDialect } from '../db/index.ts';
import { createContext } from '../context.ts';
import { createApp } from '../app.ts';

export interface FakeState {
  detail?: 'gone' | 'expired' | 'changed' | 'foreign' | 'sold' | 'uncertain' | 'error' | 'ok';
  itemCalls?: number;
  listings?: [string, number, string?][];
  ebayMode: 'ok' | 'down' | 'unauthorized';
  ebayCalls: number;
  aspectSeen: string[];
}

const CARDS: Record<string, object> = {
  'sv03.5-199': {
    id: 'sv03.5-199',
    localId: '199',
    name: 'Dracaufeu-ex',
    category: 'Pokémon',
    rarity: 'Illustration spéciale rare',
    illustrator: 'mingo',
    image: 'https://assets.tcgdex.net/fr/sv/sv03.5/199',
    types: ['Feu'],
    hp: 330,
    set: { id: 'sv03.5', name: '151' },
  },
  'sv03.5-200': {
    id: 'sv03.5-200',
    localId: '200',
    name: 'Tortank-ex',
    category: 'Pokémon',
    rarity: 'Illustration spéciale rare',
    image: 'https://assets.tcgdex.net/fr/sv/sv03.5/200',
    types: ['Eau'],
    set: { id: 'sv03.5', name: '151' },
  },
  'base1-4': {
    id: 'base1-4',
    localId: '4',
    name: 'Dracaufeu',
    category: 'Pokémon',
    rarity: 'Rare',
    image: 'https://assets.tcgdex.net/fr/base/base1/4',
    types: ['Feu'],
    set: { id: 'base1', name: 'Set de Base' },
  },
};

const LISTINGS: Record<string, [string, number, string?][]> = {
  'pokemon Dracaufeu ex 199': [
    ['Dracaufeu ex 199/165 151 FR', 300],
    ['Dracaufeu ex 199/165 151 VF near mint', 320],
    ['Dracaufeu ex 199/165 151', 310],
    ['Dracaufeu ex 199/165 151 FR très bon état', 320],
    ['Dracaufeu ex 199/165 japonaise', 150],
    ['Dracaufeu ex 199/165 PCA 10 FR', 900, '2750'],
    ['Lot de cartes Dracaufeu ex 199/165', 50],
  ],
  'pokemon Tortank ex 200': [],
};

export async function startFakes(state: FakeState) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const json = (code: number, body: unknown) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    // ── eBay
    if (url.pathname === '/identity/v1/oauth2/token') {
      state.ebayCalls++;
      if (state.ebayMode === 'unauthorized') return json(401, { error: 'invalid_client' });
      return json(200, { access_token: 'tok', expires_in: 7200 });
    }
    if (url.pathname.startsWith('/buy/browse/v1/item/')) {
      state.ebayCalls++;
      state.itemCalls = (state.itemCalls ?? 0) + 1;
      const itemId = decodeURIComponent(url.pathname.split('/').at(-1)!);
      const i = Number(itemId.split('|')[1]);
      const row = state.listings?.[i];
      if (!row || state.detail === 'gone') return json(404, {});
      if (state.detail === 'error') return json(503, {});
      return json(200, {
        itemId,
        title: row[0],
        itemWebUrl: 'https://www.ebay.fr/itm/' + i,
        price: { currency: 'EUR', value: String(state.detail === 'changed' ? row[1] + 1 : row[1]) },
        itemLocation: { country: 'FR' },
        buyingOptions: ['FIXED_PRICE'],
        conditionId: row[2] ?? '4000',
        localizedAspects: [{ name: 'Langue', value: state.detail === 'foreign' ? 'Anglais' : 'Français' }],
        itemEndDate: new Date(Date.now() + (state.detail === 'expired' ? -1000 : 3600000)).toISOString(),
        estimatedAvailabilities: state.detail === 'uncertain' ? [] : [{ estimatedAvailabilityStatus: state.detail === 'sold' ? 'OUT_OF_STOCK' : 'IN_STOCK' }],
        shippingOptions:
          req.headers['x-ebay-c-enduserctx'] === 'contextualLocation=country%3DFR%2Czip%3D69001' ? [{ shippingCost: { currency: 'EUR', value: '4.50' } }] : [],
      });
    }
    if (url.pathname === '/buy/browse/v1/item_summary/search') {
      state.ebayCalls++;
      if (state.ebayMode === 'down') return json(503, { errors: [] });
      if (req.headers['x-ebay-c-marketplace-id'] !== 'EBAY_FR') return json(400, { error: 'marketplace' });
      state.aspectSeen.push(url.searchParams.get('aspect_filter') ?? '');
      const rows = state.listings ?? LISTINGS[url.searchParams.get('q') ?? ''] ?? [];
      return json(200, {
        total: rows.length,
        next: Number(url.searchParams.get('offset')) + 200 < rows.length ? 'next' : undefined,
        itemSummaries: rows
          .map(([title, price, conditionId], i) => ({
            itemId: `v1|${i}|${title.length}`,
            title,
            price: { value: String(price), currency: 'EUR' },
            itemWebUrl: `https://www.ebay.fr/itm/${i}`,
            conditionId: conditionId ?? '4000',
            itemLocation: { country: 'FR' },
            buyingOptions: ['FIXED_PRICE'],
          }))
          .slice(Number(url.searchParams.get('offset')), Number(url.searchParams.get('offset')) + 200),
        refinement: {
          aspectDistributions: [
            {
              localizedAspectName: 'Langue',
              aspectValueDistributions: [
                { localizedAspectValue: 'Français', matchCount: 4 },
                { localizedAspectValue: 'Japonais', matchCount: 1 },
              ],
            },
          ],
        },
      });
    }
    // ── TCGdex
    if (url.pathname === '/cards' && url.searchParams.has('rarity')) {
      return json(
        200,
        Object.values(CARDS).filter((c) => (c as { rarity: string }).rarity === url.searchParams.get('rarity')?.replace(/^eq:/, '')),
      );
    }
    if (url.pathname === '/cards' && url.searchParams.has('name')) return json(200, []);
    const card = url.pathname.match(/^\/cards\/(.+)$/);
    if (card) return CARDS[decodeURIComponent(card[1] as string)] ? json(200, CARDS[decodeURIComponent(card[1] as string)]) : json(404, {});
    const set = url.pathname.match(/^\/sets\/(.+)$/);
    if (set)
      return json(200, {
        id: set[1],
        name: set[1] === 'base1' ? 'Set de Base' : '151',
        releaseDate: set[1] === 'base1' ? '1999-01-09' : '2023-09-22',
        cardCount: { official: set[1] === 'base1' ? 102 : 165 },
        serie: { id: 'sv', name: 'Écarlate et Violet' },
      });
    json(404, {});
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, close: () => new Promise<void>((r) => server.close(() => r())) };
}

export async function startApp(fakeBase: string, env: Record<string, string> = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'holovault-test-'));
  const config = loadConfig({
    NODE_ENV: 'test',
    PORT: '0',
    DATA_DIR: dir,
    SQLITE_FILE: ':memory:',
    SCHEDULER_ENABLED: 'false',
    IMAGE_PREFETCH: 'false',
    TCGDEX_API_BASE: fakeBase,
    EBAY_API_BASE: fakeBase,
    EBAY_CLIENT_ID: 'id',
    EBAY_CLIENT_SECRET: 'secret',
    RARITIES: 'Illustration spéciale rare',
    FRONTEND_DIST: path.join(dir, 'nope'),
    ...env,
  } as NodeJS.ProcessEnv);
  const ctx = createContext(config, await openTestDatabase());
  const server = createApp(ctx).listen(0, '127.0.0.1');
  await new Promise<void>((r) => server.once('listening', () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    ctx,
    base,
    async close() {
      ctx.events.close();
      await new Promise<void>((r) => server.close(() => r()));
      await ctx.handle.close();
    },
  };
}

/**
 * Base des tests : SQLite en mémoire, ou PostgreSQL embarqué (PGlite) avec TEST_DB=postgres,
 * pour vérifier que migrations et requêtes fonctionnent aussi sur Supabase.
 */
export async function openTestDatabase(instance?:PGlite) {
  if (process.env.TEST_DB !== 'postgres') return openDatabase({ file: ':memory:' });
  const pgl = instance??await PGlite.create({ parsers: { 20: Number, 1700: Number } });
  // PGlite n'a qu'une connexion : un verrou sérialise les transactions, comme un pool d'une connexion
  let queue: Promise<void> = Promise.resolve();
  const pool = {
    async connect() {
      let release!: () => void;
      const prev = queue;
      queue = new Promise<void>((r) => (release = r));
      await prev;
      return {
        async query(text: string, params?: unknown[]) {
          const r = await pgl.query(text, params as never);
          return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length, command: text.trim().split(/\s+/)[0]!.toUpperCase() };
        },
        release,
      };
    },
    async end() {
      await pgl.close();
    },
  };
  return openWithDialect(new PostgresDialect({ pool: pool as never }), 'postgres');
}

/** Petit client HTTP qui garde le cookie de session, comme un navigateur. */
export function client(base: string) {
  let cookie = '';
  return async function call(method: string, p: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(base + p, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-HoloVault': '1', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0] as string;
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, setCookie: set };
  };
}
