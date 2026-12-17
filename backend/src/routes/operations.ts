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
      usage: await repos.providers.usageToday('ebay'),
    });
  });
  return r;
}
