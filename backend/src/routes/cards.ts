import { rarityName } from '../services/rarity.ts';
import { periodChange } from '../services/period.ts';
import { compareSources, ebaySource } from '../services/sources.ts';
// Cartes : liste filtrée, fiche détaillée, historique, prévision, comparaison, recherche.
import { Router } from 'express';
import { z } from 'zod';
import type { AppContext } from '../context.ts';
import { SEGMENTS, type Segment } from '../db/schema.ts';
import { ApiError, notFound, parse } from '../http/errors.ts';
import { normalize } from '../providers/ebayParse.ts';
import { dailyObservations, forecast, marketDriftFromIndex } from '../services/forecast.ts';
import { buildRow, withPrice, toPrice, type CardRow } from '../services/marketView.ts';
import { WEIGHTS } from '../services/scoring.ts';
import { requireAuth } from '../auth/sessions.ts';

const DAY = 864e5;
export const PERIOD_DAYS: Record<string, number | null> = { '24h': 1, '7d': 7, '30d': 30, '90d': 90, '1y': 365, all: null };
export const periodSince = (p: string) => {
  const d = PERIOD_DAYS[p];
  return d ? new Date(Date.now() - d * DAY).toISOString() : null;
};

const budget = z
  .string()
  .regex(/^\d+(?:\.\d{1,2})?$/)
  .transform(Number)
  .pipe(z.number().nonnegative());
const listQuery = z
  .object({
    q: z.string().max(80).optional(),
    rarity: z.string().max(60).optional(),
    set: z.string().max(40).optional(),
    type: z.string().max(30).optional(),
    signal: z.string().max(60).optional(),
    segment: z.enum(SEGMENTS).default('raw'),
    confidence: z.coerce.number().int().min(0).max(100).optional(),
    min: budget.optional(),
    max: budget.optional(),
    priced: z.enum(['0', '1']).optional(),
    ids: z.string().max(4000).optional(),
    sort: z.enum(['score', 'price', 'priceAsc', 'change7d', 'change7dAsc', 'change30d', 'change30dAsc', 'offers', 'newest', 'name', 'checked']).default('score'),
    limit: z.coerce.number().int().min(1).max(200).default(48),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .refine((q) => q.min === undefined || q.max === undefined || q.min <= q.max, 'Minimum supérieur au maximum')
  .refine((q) => {
    const signals = q.signal?.split(',') ?? [];
    const empty = signals.includes('unpriced') || q.priced === '0';
    return (
      signals.every((s) => ['unpriced', 'watch', 'buy', 'strong', 'avoid', 'hot'].includes(s)) &&
      !(empty && (q.priced === '1' || q.min !== undefined || q.max !== undefined || q.confidence !== undefined || signals.some((s) => s !== 'unpriced')))
    );
  }, 'Filtres incompatibles');

const n = (v: number | null | undefined, fallback: number) => (v === null || v === undefined ? fallback : v);

export function filterRows(rows: CardRow[], q: z.infer<typeof listQuery>) {
  let list = rows;
  if (q.ids) {
    const ids = new Set(q.ids.split(','));
    list = list.filter((r) => ids.has(r.id));
  }
  if (q.q) {
    const t = normalize(q.q);
    list = list.filter((r) => normalize(`${r.name} ${r.set.name} ${r.illustrator ?? ''} ${r.number} ${r.id}`).includes(t));
  }
  if (q.rarity) list = list.filter((r) => r.rarity === rarityName(q.rarity!));
  if (q.set) list = list.filter((r) => r.set.id === q.set);
  if (q.type) list = list.filter((r) => r.types.includes(q.type as string));
  if (q.signal) {
    const s = new Set(q.signal.split(','));
    list = list.filter((r) => s.has(r.score.signal));
  }
  if (q.confidence !== undefined) list = list.filter((r) => (r.price?.confidence?.score ?? -1) >= q.confidence!);
  if (q.priced === '0') list = list.filter((r) => !r.price?.median);
  if (q.priced === '1') list = list.filter((r) => r.price?.median && r.price.offers > 0);
  if (q.min !== undefined) list = list.filter((r) => (r.price?.median ?? -1) >= (q.min as number));
  if (q.max !== undefined) list = list.filter((r) => r.price?.median !== null && r.price?.median !== undefined && r.price.median <= (q.max as number));
  const sorters: Record<string, (a: CardRow, b: CardRow) => number> = {
    score: (a, b) => n(b.score.score, -1) - n(a.score.score, -1),
    price: (a, b) => n(b.price?.median, -1) - n(a.price?.median, -1),
    priceAsc: (a, b) => n(a.price?.median, Infinity) - n(b.price?.median, Infinity),
    change7d: (a, b) => n(b.price?.change7d, -Infinity) - n(a.price?.change7d, -Infinity),
    change7dAsc: (a, b) => n(a.price?.change7d, Infinity) - n(b.price?.change7d, Infinity),
    change30d: (a, b) => n(b.price?.change30d, -Infinity) - n(a.price?.change30d, -Infinity),
    change30dAsc: (a, b) => n(a.price?.change30d, Infinity) - n(b.price?.change30d, Infinity),
    offers: (a, b) => n(b.price?.offers, -1) - n(a.price?.offers, -1),
    newest: (a, b) => String(b.set.releaseDate ?? '').localeCompare(String(a.set.releaseDate ?? '')) || a.localId.localeCompare(b.localId, 'fr', { numeric: true }),
    name: (a, b) => a.name.localeCompare(b.name, 'fr'),
    checked: (a, b) => String(b.priceCheckedAt ?? '').localeCompare(String(a.priceCheckedAt ?? '')),
  };
  return [...list].sort(sorters[q.sort]);
}

export function cardsRouter(ctx: AppContext) {
  const r = Router();
  const { repos, view, scheduler, priceRefresh } = ctx;

  async function loadRow(id: string): Promise<CardRow> {
    const rows = await view.rows();
    const row = rows.find((x) => x.id === id);
    if (row) return row;
    const card = await repos.cards.get(id);
    if (!card) throw notFound('Carte');
    const [set, latest] = await Promise.all([repos.cards.getSet(card.set_id), repos.prices.latestFor(id)]);
    return buildRow(
      card,
      set,
      latest.find((p) => p.segment === 'raw'),
    );
  }

  r.get('/cards', async (req, res) => {
    const q = parse(listQuery, req.query);
    let rows = await view.rows();
    if (q.segment !== 'raw') {
      const byId = new Map((await repos.prices.allLatest(q.segment)).map((p) => [p.card_id, p]));
      rows = rows.map((c) => withPrice(c, toPrice(byId.get(c.id))));
    }
    const list = filterRows(rows, q);
    res.json({ total: list.length, items: list.slice(q.offset, q.offset + q.limit) });
  });

  r.get('/meta', async (_req, res) => {
    const rows = await view.rows();
    const sets = new Map<string, { id: string; name: string; serie: string | null; releaseDate: string | null; cards: number }>();
    for (const x of rows) {
      const s = sets.get(x.set.id) ?? { id: x.set.id, name: x.set.name, serie: x.set.serie, releaseDate: x.set.releaseDate, cards: 0 };
      s.cards++;
      sets.set(x.set.id, s);
    }
    res.json({
      rarities: [...new Set(rows.map((x) => x.rarity).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'fr')),
      types: [...new Set(rows.flatMap((x) => x.types))].sort((a, b) => a.localeCompare(b, 'fr')),
      sets: [...sets.values()].sort((a, b) => String(b.releaseDate ?? '').localeCompare(String(a.releaseDate ?? ''))),
      segments: SEGMENTS,
      weights: WEIGHTS,
    });
  });

  r.get('/cards/:id', async (req, res) => {
    const id = parse(z.string().min(1).max(60), req.params.id);
    const row = await loadRow(id);
    const [latest, sample, watch] = await Promise.all([
      repos.prices.latestFor(id),
      repos.prices.sample(id),
      req.user ? repos.watchlist.get(req.user.id, id) : Promise.resolve(undefined),
    ]);
    repos.market.addView(id).catch(() => {});
    // Le service limite les relevés à la demande selon la fraîcheur et le quota.
    const refreshing = priceRefresh.isRefreshing(id) || (await scheduler.requestCard(id).catch(() => false));
    const q = `${row.name.replace(/[-_]/g, ' ')} ${row.localId}`;
    res.json({
      card: row,
      refreshing,
      scores: Object.fromEntries(SEGMENTS.map((s) => [s, withPrice(row, toPrice(latest.find((p) => p.segment === s))).score])),
      segments: Object.fromEntries(SEGMENTS.map((s) => [s, toPrice(latest.find((p) => p.segment === s))])),
      priceSources: await compareSources(id, [ebaySource(latest)]),
      listings: sample,
      watch: watch ?? null,
      links: {
        ebayActive: `https://www.ebay.fr/sch/i.html?_nkw=${encodeURIComponent(`pokemon ${q}`)}&_sacat=${ctx.config.EBAY_CATEGORY_ID}&LH_PrefLoc=1`,
        ebaySold: `https://www.ebay.fr/sch/i.html?_nkw=${encodeURIComponent(`pokemon ${q}`)}&_sacat=${ctx.config.EBAY_CATEGORY_ID}&LH_PrefLoc=1&LH_Sold=1&LH_Complete=1`,
        cardmarket: `https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=${encodeURIComponent(row.name)}`,
      },
      sources: {
        catalog: 'TCGdex (catalogue officiel en français)',
        prices: row.price
          ? `eBay.fr — annonces à prix fixe, articles en France, ${row.price.langMethod === 'aspect' ? 'langue « Français » filtrée par eBay' : 'langue française détectée dans le titre'}`
          : null,
      },
    });
  });

  r.get('/cards/:id/legacy', async (req, res) => {
    if (!(await repos.cards.get(req.params.id))) throw notFound('Carte');
    res.json({ points: await repos.prices.history(req.params.id, 'raw', null, true) });
  });
  r.get('/cards/:id/history', async (req, res) => {
    const id = parse(z.string().min(1).max(60), req.params.id);
    const q = parse(
      z.object({
        segment: z.enum(SEGMENTS as [Segment, ...Segment[]]).default('raw'),
        period: z.enum(Object.keys(PERIOD_DAYS) as [string, ...string[]]).default('90d'),
      }),
      req.query,
    );
    if (!(await repos.cards.get(id))) throw notFound('Carte');
    const [points, latest] = await Promise.all([repos.prices.history(id, q.segment, periodSince(q.period)), repos.prices.latestFor(id)]);
    const price = toPrice(latest.find((p) => p.segment === q.segment));
    res.json({ segment: q.segment, period: q.period, points, change: await periodChange(repos.prices, id, price, q.period, points) });
  });

  r.get('/cards/:id/forecast', async (req, res) => {
    const id = parse(z.string().min(1).max(60), req.params.id);
    const q = parse(z.object({ segment: z.enum(SEGMENTS as [Segment, ...Segment[]]).default('raw') }), req.query);
    if (!(await repos.cards.get(id))) throw notFound('Carte');
    const [points, index] = await Promise.all([repos.prices.history(id, q.segment, null), repos.market.index(null)]);
    const first = index[0];
    const last = index[index.length - 1];
    const marketSpan = first && last ? (Date.parse(last.day) - Date.parse(first.day)) / DAY : 0;
    res.json({ segment: q.segment, ...forecast(dailyObservations(points), marketDriftFromIndex(index), marketSpan) });
  });

  r.get('/compare', async (req, res) => {
    const q = parse(
      z.object({
        ids: z.string().min(1).max(400),
        segment: z.enum(SEGMENTS).default('raw'),
        period: z.enum(Object.keys(PERIOD_DAYS) as [string, ...string[]]).default('90d'),
      }),
      req.query,
    );
    const ids = [...new Set(q.ids.split(','))].slice(0, 5);
    if (ids.length < 1) throw new ApiError(400, 'Aucune carte à comparer', 'validation');
    const since = periodSince(q.period);
    const series = await Promise.all(
      ids.map(async (id) => {
        const row = await loadRow(id).catch(() => null);
        if (!row) return null;
        const refreshing = await scheduler.requestCard(id).catch(() => false);
        const [history, latest] = await Promise.all([repos.prices.history(id, q.segment, since), repos.prices.latestFor(id)]);
        const pts = history.flatMap((p) => (p.median !== null ? [{ t: p.t, v: p.median }] : []));
        const price = toPrice(latest.find((p) => p.segment === q.segment));
        const change = await periodChange(repos.prices, id, price, q.period, history);
        const base = pts[0]?.v;
        const segments = Object.fromEntries(SEGMENTS.map((s) => [s, toPrice(latest.find((p) => p.segment === s))]));
        return {
          card: withPrice(row, price),
          change,
          refreshing,
          segments,
          points: pts.map((p) => ({ ...p, base100: base ? Math.round((p.v / base) * 10000) / 100 : null })),
        };
      }),
    );
    res.json({ period: q.period, series: series.filter(Boolean) });
  });

  r.get('/search', async (req, res) => {
    const q = parse(z.object({ q: z.string().trim().min(2).max(60) }), req.query);
    const t = normalize(q.q);
    const local = (await view.rows()).filter((x) => normalize(`${x.name} ${x.set.name} ${x.number}`).includes(t)).slice(0, 24);
    let remote: { id: string; name: string; localId: string; image: string | null; tracked: false }[] = [];
    let remoteError: string | null = null;
    if (local.length < 24) {
      try {
        const known = new Set(local.map((x) => x.id));
        const found = await ctx.tcgdex.searchByName(q.q, 30);
        const existing = new Set((await repos.cards.search(q.q, 200)).map((c) => c.id));
        remote = found
          .filter((c) => !known.has(c.id) && !existing.has(c.id))
          .slice(0, 24 - local.length)
          .map((c) => ({ id: c.id, name: c.name, localId: c.localId, image: c.image ?? null, tracked: false as const }));
      } catch (e) {
        remoteError = `Catalogue TCGdex indisponible : ${(e as Error).message}`;
      }
    }
    res.json({ local, remote, remoteError });
  });

  /** Ajoute au catalogue une carte FR trouvée par la recherche (sans la suivre). */
  r.post('/cards/:id/import', requireAuth, async (req, res) => {
    const id = parse(z.string().regex(/^[A-Za-z0-9.\-_]{2,60}$/), req.params.id);
    if (!(await repos.cards.get(id))) {
      try {
        await ctx.catalog.importCard(id);
      } catch {
        throw notFound('Carte (catalogue TCGdex)');
      }
      view.invalidate();
    }
    res.json({ card: await loadRow(id) });
  });

  return r;
}
