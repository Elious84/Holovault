// npm run demo — base de DÉMONSTRATION séparée (data/holovault-demo.sqlite), pour montrer l'application
// avec un an de courbes. La vraie base n'est jamais modifiée.
//  - catalogue, prix actuels et annonces : copiés de la vraie base (relevés eBay.fr réels) ;
//  - historique des 12 derniers mois : SIMULÉ (marche aléatoire qui aboutit exactement au vrai prix actuel),
//    marqué lang_method = 'demo' ; l'interface affiche un bandeau « démonstration » en permanence ;
//  - compte de démonstration : demo@holovault.test / holovault-demo (collection, prix d'achat, alerte).
// Options : --reset pour reconstruire la démo ; --from-seed pour partir de backend/demo/seed.json.gz
// (démo en ligne : prix réels exportés par « npm run demo:seed », sans accès à la vraie base).
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import SQLite from 'better-sqlite3';
import { loadConfig } from '../config.ts';
import { createContext } from '../context.ts';
import { openDatabase } from '../db/index.ts';
import type { Database, PriceSnapshotsTable, Segment } from '../db/schema.ts';
import { hashPassword } from '../auth/password.ts';
import { logger } from '../logger.ts';

const log = logger('démo');
export const DEMO_FILE = 'holovault-demo.sqlite';
export const DEMO_EMAIL = 'demo@holovault.test';
export const DEMO_PASSWORD = 'holovault-demo';
const DAY = 864e5;
const SEED_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'demo', 'seed.json.gz');

const config = loadConfig();
const realPath = config.dbPath;
const demoPath = path.join(config.DATA_DIR, DEMO_FILE);
const fromSeed = process.argv.includes('--from-seed') || !existsSync(realPath);

if (existsSync(demoPath) && !process.argv.includes('--reset')) {
  log.info(`démo déjà prête (${demoPath}) — « npm run demo:build -- --reset » pour la reconstruire`);
  process.exit(0);
}
if (fromSeed && !existsSync(SEED_FILE)) {
  log.error('ni vraie base ni graine (backend/demo/seed.json.gz) : lance « npm start » puis « npm run demo:seed »');
  process.exit(1);
}
for (const f of [demoPath, `${demoPath}-wal`, `${demoPath}-shm`]) rmSync(f, { force: true });

if (!fromSeed) {
  // Copie cohérente de la vraie base (même si le serveur tourne)
  const real = new SQLite(realPath, { readonly: true });
  await real.backup(demoPath);
  real.close();
}

const handle = await openDatabase({ file: demoPath });
const ctx = createContext({ ...config, SQLITE_FILE: DEMO_FILE, DEMO_MODE: true, IMAGE_PREFETCH: false }, handle);
const { db, repos } = ctx;

if (fromSeed) {
  const seedData = JSON.parse(gunzipSync(readFileSync(SEED_FILE)).toString('utf8')) as Record<string, unknown[]>;
  for (const t of ['sets', 'cards', 'price_latest', 'listings_sample', 'provider_meta'] as const) {
    const rows = (seedData[t] ?? []) as Database[typeof t][];
    for (let i = 0; i < rows.length; i += 300) await db.insertInto(t).values(rows.slice(i, i + 300) as never).execute();
  }
  log.info(`graine chargée (${seedData.exportedAt?.[0] ?? '?'}) : ${(seedData.cards ?? []).length} cartes`);
}

// Générateur pseudo-aléatoire reproductible
let seed = 20261216;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());

// Aucun compte réel dans la démo
await db.deleteFrom('users').execute();
await db.deleteFrom('card_views').execute();

const latest = await db.selectFrom('price_latest').selectAll().execute();
const byCard = new Map<string, typeof latest>();
for (const p of latest) byCard.set(p.card_id, [...(byCard.get(p.card_id) ?? []), p]);
const cards = new Map((await repos.cards.all()).map((c) => [c.id, c]));
const sets = new Map((await repos.cards.allSets()).map((s) => [s.id, s]));

const now = Date.now();
const today = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
// Facteur commun du marché : légère hausse sur l'année, avec des phases
const market = Array.from({ length: 366 }, () => gauss() * 0.004);

let rows: import('kysely').Insertable<PriceSnapshotsTable>[] = [];
let inserted = 0;
const flush = async () => {
  for (let i = 0; i < rows.length; i += 400) await db.insertInto('price_snapshots').values(rows.slice(i, i + 400) as never).execute();
  inserted += rows.length;
  rows = [];
};
const paths = new Map<string, number[]>(); // ratio prix(jour d) / prix actuel, pour la collection

for (const [cardId, segs] of byCard) {
  const raw = segs.find((s) => s.segment === 'raw');
  if (!raw?.price_median) continue;
  const card = cards.get(cardId);
  const release = card ? Date.parse(sets.get(card.set_id)?.release_date ?? '') : NaN;
  const days = Math.max(20, Math.min(365, Number.isFinite(release) ? Math.floor((today - release) / DAY) : 365));
  const mu = 0.12 + gauss() * 0.3; // tendance annuelle propre à la carte
  const sigma = 0.008 + rnd() * 0.014;
  const ratio = [1];
  let lp = 0;
  for (let d = 1; d <= days; d++) {
    const jump = rnd() < 0.01 ? gauss() * 0.08 : 0;
    lp -= mu / 365 + (market[d] ?? 0) + sigma * gauss() + jump + 0.08 / 365;
    ratio.push(Math.exp(lp));
  }
  paths.set(cardId, ratio);
  for (const s of segs) {
    if (!s.price_median) continue;
    for (let d = days; d >= 1; d--) {
      if (d > 60 && d % 7 !== 0) continue; // quotidien sur 60 jours, hebdomadaire avant (base légère)
      const p = s.price_median * ratio[d]! * (1 + gauss() * 0.01);
      const r = (lo: number, hi: number) => Math.round(p * (lo + rnd() * (hi - lo)) * 100) / 100;
      rows.push({
        card_id: cardId,
        source: 'ebay_fr',
        segment: s.segment as Segment,
        captured_at: new Date(today - d * DAY + (10 + rnd() * 8) * 3600e3).toISOString(),
        currency: 'EUR',
        offers: Math.max(1, Math.round(s.offers * (0.6 + rnd() * 0.8))),
        price_min: r(0.74, 0.88),
        price_p25: r(0.88, 0.95),
        price_median: Math.round(p * 100) / 100,
        price_mean: r(1.01, 1.07),
        price_p75: r(1.06, 1.15),
        price_max: r(1.25, 1.7),
        separated:1,lang_method: 'demo',
      });
    }
  }
  if (rows.length > 4000) await flush();
}
await flush();
log.info(`${inserted} relevés simulés sur ${paths.size} cartes cotées`);

// Relevé « actuel » = les vrais chiffres, enregistré maintenant : les variations 24 h / 7 j / 30 j / 1 an se calculent
for (const [cardId, segs] of byCard) {
  const sample = await repos.prices.sample(cardId);
  await repos.prices.saveRefresh(
    cardId,
    new Date(now).toISOString(),
    segs[0]!.lang_method,
    segs.map((s) => ({
      segment: s.segment as Segment,
      offers_total: s.offers_total,
      offers: s.offers,
      price_min: s.price_min,
      price_p25: s.price_p25,
      price_median: s.price_median,
      price_mean: s.price_mean,
      price_p75: s.price_p75,
      price_max: s.price_max,
    })),
    sample.map(({ card_id: _c, captured_at: _t, ...l }) => l),
  );
}
await ctx.scheduler.rebuildIndex();

// Compte et collection de démonstration
const user = await repos.users.create(DEMO_EMAIL, 'Dresseur démo', await hashPassword(DEMO_PASSWORD));
const top = [...byCard.entries()]
  .map(([id, segs]) => ({ id, median: segs.find((s) => s.segment === 'raw')?.price_median ?? 0 }))
  .filter((x) => x.median >= 30 && paths.has(x.id))
  .sort((a, b) => b.median - a.median)
  .slice(0, 9);
for (const [i, c] of top.entries()) {
  const ratio = paths.get(c.id)!;
  const ago = Math.min(ratio.length - 1, 120 + i * 20);
  const buy = Math.round(c.median * ratio[ago]! * 100) / 100;
  await repos.watchlist.add(user!.id, c.id, buy, {
    buy_price: buy,
    quantity: i % 3 === 0 ? 2 : 1,
    alert_below: i === 1 ? Math.round(c.median * 1.05) : null, // une alerte déclenchée pour l'exemple
    note: i === 0 ? 'Exemple : achetée il y a quelques mois' : null,
  });
}
// Consultations (« les plus consultées »)
for (const c of [...byCard.keys()].sort(() => rnd() - 0.5).slice(0, 40)) {
  for (let d = 0; d < 30; d++) {
    const views = Math.floor(rnd() * rnd() * 25);
    if (views)
      await db
        .insertInto('card_views')
        .values({ card_id: c, day: new Date(today - d * DAY).toISOString().slice(0, 10), views })
        .execute();
  }
}

await handle.close();
log.info(`démo prête : ${demoPath} — compte ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
