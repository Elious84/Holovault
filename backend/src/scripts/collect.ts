// npm run collect — un passage complet du relevé, puis arrêt. Lancé toutes les 15 min par GitHub Actions
// (.github/workflows/collect.yml) en ligne, où le serveur Render peut dormir sans interrompre l'historique.
//  1. catalogue TCGdex si le dernier import date de plus de CATALOG_REFRESH_HOURS ;
//  2. cycle de prix eBay.fr (quota réparti sur la journée, cartes jamais relevées d'abord) + indice ;
//  3. maintenance (sessions expirées, compactage de l'historique).
import { loadConfig } from '../config.ts';
import { createContext, openConfiguredDatabase } from '../context.ts';
import { logger } from '../logger.ts';

const log = logger('relevé');
const config = loadConfig();
if (!config.ebayConfigured) log.warn('EBAY_CLIENT_ID / EBAY_CLIENT_SECRET absents : seul le catalogue sera mis à jour');

const ctx = createContext({ ...config, IMAGE_PREFETCH: false }, await openConfiguredDatabase(config));
let exitCode = 0;
try {
  const lastCatalog = await ctx.repos.providers.lastJob('catalog', 'ok');
  const age = lastCatalog ? Date.now() - Date.parse(lastCatalog.started_at) : Infinity;
  if ((await ctx.repos.cards.count()) === 0 || age > config.CATALOG_REFRESH_HOURS * 3600e3) await ctx.scheduler.jobs.catalog();

  const r = await ctx.scheduler.jobs.market();
  if (!r || r.status === 'error' || (r.status==='skipped'&&r.reason==='ebay_non_configure')) exitCode = 1;
  if (new Date().getUTCMinutes() < 30 && new Date().getUTCHours() === 3) await ctx.scheduler.jobs.housekeeping();
  else await ctx.repos.users.purgeExpiredSessions();
} catch (e) {
  log.error('relevé en échec', e);
  exitCode = 1;
} finally {
  ctx.events.close();
  await ctx.handle.close();
}
process.exit(exitCode);
