import { outcomes } from '../services/outcomes.ts';
import { rarityName } from '../services/rarity.ts';
import { extensions, median } from '../services/extensions.ts';
import { opportunities } from '../services/opportunities.ts';
import { explainDeals } from '../services/confidence.ts';
import { DEFAULT_DISCOUNT, freshSince } from '../services/deals.ts';
import { SEGMENTS } from '../db/schema.ts';
// Marché global : indicateurs, indice historique, plus fortes hausses/baisses, cartes les plus consultées.
import { Router } from 'express';
import { z } from 'zod';
import type { AppContext } from '../context.ts';
import { parse } from '../http/errors.ts';
import { indexChange } from '../services/marketIndex.ts';
import type { CardRow } from '../services/marketView.ts';
import { PERIOD_DAYS } from './cards.ts';

const DAY = 864e5;
const FRESH_DAYS = 14; // une cote plus ancienne n'entre pas dans les indicateurs
const MIN_PRICE_MOVERS = 2;

export function marketRouter(ctx: AppContext) {
  const r = Router();
  const { repos, view } = ctx;
  r.get('/market/results', async (_, res) => {
    res.json(outcomes(await repos.market.results()));
  });
  r.get('/market/extensions', async (_, res) => {
    res.json(extensions(await view.rows()));
  });
  r.get('/quality', async (_req, res) => {
    res.json(await repos.prices.quality(freshSince(Date.now())));
  });
  r.get('/opportunities', async (req, res) => {
    const q = parse(
      z.object({
        set: z.string().optional(),
        rarity: z
          .string()
          .transform((s) => rarityName(s) ?? undefined)
          .optional(),
        signal: z.enum(['strong', 'buy', 'watch', 'avoid', 'hot']).optional(),
        max: z.coerce.number().nonnegative().optional(),
        offers: z.coerce.number().int().nonnegative().optional(),
      }),
      req.query,
    );
    res.json(opportunities(await view.rows(), q));
  });
  r.get('/deals', async (req, res) => {
    const q = parse(
      z.object({
        set: z.string().optional(),
        rarity: z
          .string()
          .transform((s) => rarityName(s) ?? undefined)
          .optional(),
        segment: z.enum(SEGMENTS).optional(),
        max: z.coerce.number().nonnegative().optional(),
        discount: z.coerce.number().min(0).max(100).default(DEFAULT_DISCOUNT),
        sort: z.enum(['price', 'discount', 'recent']).default('discount'),
      }),
      req.query,
    );
    const now = Date.now();
    res.json({ items: explainDeals(await repos.prices.deals(q, freshSince(now), new Date(now).toISOString())) });
  });

  r.get('/market/overview', async (req, res) => {
    const q = parse(z.object({ movers: z.enum(['24h', '7d', '30d']).default('7d') }), req.query);
    const rows = await view.rows();
    const freshSince = new Date(Date.now() - FRESH_DAYS * DAY).toISOString();
    const priced = rows.filter((x): x is CardRow & { price: NonNullable<CardRow['price']> } =>
      Boolean(x.price && x.price.median && x.price.offers > 0 && x.price.capturedAt >= freshSince),
    );
    const medians = priced.map((x) => x.price.median as number).sort((a, b) => a - b);
    const total = medians.reduce((a, b) => a + b, 0);
    const series = await repos.market.index(null);
    const key = q.movers === '24h' ? 'change24h' : q.movers === '7d' ? 'change7d' : 'change30d';
    const movers = priced.filter((x) => x.price[key] !== null && (x.price.median as number) >= MIN_PRICE_MOVERS);
    const viewed = await repos.market.mostViewed(new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10), 8);
    const byId = new Map(rows.map((x) => [x.id, x]));

    const rarity = new Map<string, { rarity: string; cards: number; sum: number; chg: number; chgN: number }>();
    for (const x of priced) {
      const k = x.rarity ?? 'Inconnue';
      const e = rarity.get(k) ?? { rarity: k, cards: 0, sum: 0, chg: 0, chgN: 0 };
      e.cards++;
      e.sum += x.price.median as number;
      if (x.price.change30d !== null) {
        e.chg += x.price.change30d;
        e.chgN++;
      }
      rarity.set(k, e);
    }
    const signals: Record<string, number> = {};
    for (const x of rows) signals[x.score.signal] = (signals[x.score.signal] ?? 0) + 1;
    const snap = await repos.prices.snapshotStats();

    res.json({
      generatedAt: new Date().toISOString(),
      lastPriceAt: snap.last,
      historySince: snap.first,
      coverage: { catalog: rows.length, universe: rows.filter((x) => x.inUniverse).length, priced: priced.length, freshDays: FRESH_DAYS },
      indicators: {
        totalValue: priced.length ? Math.round(total * 100) / 100 : null,
        averagePrice: priced.length ? Math.round((total / priced.length) * 100) / 100 : null,
        medianPrice: median(medians),
        indexValue: series[series.length - 1]?.index_value ?? null,
        change: { '24h': indexChange(series, 1), '7d': indexChange(series, 7), '30d': indexChange(series, 30), '1y': indexChange(series, 365) },
      },
      signals,
      movers: {
        period: q.movers,
        up: [...movers]
          .filter((x) => (x.price[key] as number) > 0)
          .sort((a, b) => (b.price[key] as number) - (a.price[key] as number))
          .slice(0, 8),
        down: [...movers]
          .filter((x) => (x.price[key] as number) < 0)
          .sort((a, b) => (a.price[key] as number) - (b.price[key] as number))
          .slice(0, 8),
      },
      mostViewed: viewed.map((v) => ({ views: Number(v.views), card: byId.get(v.card_id) })).filter((v) => v.card),
      mostOffered: [...priced].sort((a, b) => b.price.offers - a.price.offers).slice(0, 8),
      topPicks: priced
        .filter((x) => x.score.signal !== 'hot' && x.score.score !== null)
        .sort((a, b) => (b.score.score as number) - (a.score.score as number))
        .slice(0, 12),
      byRarity: [...rarity.values()]
        .map((e) => ({ rarity: e.rarity, cards: e.cards, averagePrice: Math.round((e.sum / e.cards) * 100) / 100, change30d: e.chgN ? e.chg / e.chgN : null }))
        .sort((a, b) => b.averagePrice - a.averagePrice),
    });
  });

  r.get('/market/index', async (req, res) => {
    const q = parse(z.object({ period: z.enum(Object.keys(PERIOD_DAYS) as [string, ...string[]]).default('90d') }), req.query);
    const days = PERIOD_DAYS[q.period];
    const since = days ? new Date(Date.now() - days * DAY).toISOString().slice(0, 10) : null;
    res.json({ period: q.period, points: await repos.market.index(since) });
  });

  return r;
}
