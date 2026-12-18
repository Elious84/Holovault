// État des sources de données, événements temps réel, images.
import { Router } from 'express';
import { z } from 'zod';
import type { AppContext } from '../context.ts';
import { ApiError, parse } from '../http/errors.ts';
import { cadence,rotation } from '../services/cadence.ts';
import { PROVIDER } from '../services/priceRefresh.ts';

export function systemRouter(ctx: AppContext) {
  const r = Router();
  const { repos, config, scheduler } = ctx;

  // Sonde légère (Render, surveillance) : ne touche pas à la base
  r.get('/health', (_req, res) => {
    res.json({ ok: true, version: process.env.RENDER_GIT_COMMIT?.slice(0, 12) ?? 'local' });
  });

  r.get('/status', async (_req, res) => {
    const [providers, usage, lang, lastCatalog, lastMarket, snap, rows] = await Promise.all([
      repos.providers.allStatus(),
      repos.providers.usageToday(PROVIDER),
      repos.providers.getMeta(PROVIDER, 'language_aspect'),
      repos.providers.lastJob('catalog'),
      repos.providers.lastJob('market'),
      repos.prices.snapshotStats(),
      ctx.view.rows(),
    ]);
    const s = scheduler.state();
    // Relevé externe (GitHub Actions) : le dernier cycle est celui enregistré en base
    const dbCycle = lastMarket?.finished_at
      ? { status: lastMarket.status, ...(lastMarket.details ? (JSON.parse(lastMarket.details) as object) : {}), at: lastMarket.finished_at }
      : null;
    const lastCycle = s.lastCycle && (!dbCycle || s.lastCycle.at >= dbCycle.at) ? s.lastCycle : dbCycle;
    const checks = cadence(await repos.providers.recentJobs(new Date(Date.now() - 86400000).toISOString()), config.MARKET_REFRESH_MINUTES);
    const nextMarketAt = s.nextMarketAt;
    res.json({
      cadence: checks,rotation:rotation(rows.filter(c=>c.inUniverse)),
      demo: config.DEMO_MODE,
      serverTime: new Date().toISOString(),
      refreshMinutes: config.MARKET_REFRESH_MINUTES,
      nextMarketAt,
      lastCycle,
      running: s.running,
      ebay: {
        configured: config.ebayConfigured || config.DEMO_MODE,
        marketplace: 'EBAY_FR',
        languageFilter: lang ? { method: 'aspect', ...(JSON.parse(lang) as object) } : { method: 'title' },
        usageToday: usage,
        dailyBudget: config.EBAY_DAILY_CALL_BUDGET,
      },
      providers,
      jobs: { catalog: lastCatalog ?? null, market: lastMarket ?? null },
      data: {
        cards: rows.length,
        universe: rows.filter((x) => x.inUniverse).length,
        priced: rows.filter((x) => x.price?.median).length,
        snapshots: snap.count,
        firstSnapshotAt: snap.first,
        lastSnapshotAt: snap.last,
      },
    });
  });

  r.get('/events', (_req, res) => ctx.events.subscribe(res));

  return r;
}

export function imagesRouter(ctx: AppContext) {
  const r = Router();
  r.get('/img', async (req, res) => {
    const { u } = parse(z.object({ u: z.string().url().max(300) }), req.query);
    try {
      const img = await ctx.images.get(u);
      res.set({ 'Content-Type': img.type, 'Cache-Control': 'public, max-age=2592000, immutable' }).send(img.body);
    } catch (e) {
      if ((e as { status?: number }).status === 400) throw new ApiError(400, 'URL d’image non autorisée', 'bad_image_url');
      throw new ApiError(502, 'Image indisponible chez TCGdex', 'image_unavailable');
    }
  });
  return r;
}
