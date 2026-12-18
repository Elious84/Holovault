import { trade } from '../services/fifo.ts';
import { endpoint, subscription } from '../providers/push.ts';
import { search } from '../services/radar.ts';
import { z } from 'zod';
import { parse } from '../http/errors.ts';
import { freshSince } from '../services/deals.ts';
import { fingerprint } from '../services/review.ts';
import { Router } from 'express';
import type { AppContext } from '../context.ts';
import { requireAuth } from '../auth/sessions.ts';
import { ApiError } from '../http/errors.ts';
import { cadence } from '../services/cadence.ts';
export function operationsRouter(ctx: AppContext) {
  const r = Router();
  const { config, repos } = ctx;
  r.use('/admin', requireAuth, (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (config.DEMO_MODE || !config.ADMIN_USER_IDS.includes(req.user!.id)) throw new ApiError(403, 'Accès réservé aux administrateurs', 'admin');
    next();
  });
  r.get('/admin', async (_, res) => {
    const jobs = await repos.providers.recentJobs(new Date(Date.now() - 86400000).toISOString());
    res.json({
      cadence: cadence(jobs, config.MARKET_REFRESH_MINUTES),
      jobs: jobs.slice(0, 30).map(({ status, started_at }) => ({ status, started_at })),
      smtp: !!ctx.mailer,
      ebay: !!ctx.ebay,
      usage: await repos.providers.usageToday('ebay_fr'),
    });
  });
  async function queue() {
    const now = Date.now();
    const done = new Set((await repos.prices.reviews()).map((v) => v.fingerprint));
    return (await repos.prices.deals({ discount: 15, sort: 'discount' }, freshSince(now), new Date(now).toISOString()))
      .map((d) => ({ key: fingerprint(d.card_id, d.item_id, d.title), card: d.card_id, name: d.name, title: d.title, url: d.url }))
      .filter((d) => !done.has(d.key));
  }
  r.get('/admin/audit', async (_, res) => {
    res.json({ pending: (await queue()).slice(0, 30), count: (await repos.prices.reviews()).length });
  });
  r.post('/admin/audit', async (req, res) => {
    const { key, verdict } = parse(z.object({ key: z.string().length(64), verdict: z.enum(['ok', 'identity', 'condition', 'other']) }), req.body);
    const item = (await queue()).find((i) => i.key === key);
    if (!item) throw new ApiError(409, 'Annonce expirée ou déjà examinée', 'expired');
    await repos.prices.review(item.card, key, verdict);
    res.sendStatus(204);
  });
  r.use('/me/radar', requireAuth);
  r.get('/me/radar', async (req, res) => {
    res.set('Cache-Control', 'private, no-store').json(await repos.alerts.searches(req.user!.id));
  });
  r.post('/me/radar', async (req, res) => {
    const filters = parse(search, req.body);
    await repos.alerts.save(req.user!.id, JSON.stringify(filters));
    res.sendStatus(204);
  });
  r.delete('/me/radar/:id', async (req, res) => {
    await repos.alerts.remove(req.user!.id, req.params.id);
    res.sendStatus(204);
  });
  r.use('/me/push', requireAuth);
  r.get('/me/push', (_, res) => {
    res.json({ key: ctx.push?.publicKey ?? null });
  });
  r.post('/me/push', async (req, res) => {
    const sub = parse(subscription, req.body);
    if (!ctx.push) throw new ApiError(503, 'Push non configuré', 'push');
    await repos.push.save(req.user!.id, sub.endpoint, JSON.stringify(sub.keys));
    res.sendStatus(204);
  });
  r.delete('/me/push', async (req, res) => {
    await repos.push.remove(req.user!.id, parse(z.object({ endpoint }), req.body).endpoint);
    res.sendStatus(204);
  });
  r.use('/me/trades', requireAuth, (_, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  r.get('/me/trades', async (req, res) => {
    res.json(await repos.ledger.list(req.user!.id));
  });
  r.post('/me/trades', async (req, res) => {
    const data = parse(trade, req.body);
    if (!(await repos.cards.get(data.card_id))) throw new ApiError(404, 'Carte inconnue');
    res.status(201).json(await repos.ledger.write(req.user!.id, data));
  });
  r.delete('/me/trades/:id', async (req, res) => {
    res.json(await repos.ledger.write(req.user!.id, parse(z.coerce.number().int().positive(), req.params.id)));
  });
  return r;
}
