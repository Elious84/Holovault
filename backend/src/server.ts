// Point d'entrée : configuration → base (migrations) → contexte → planificateur → HTTP.
import { flushPush } from './services/push.ts';
import { loadConfig } from './config.ts';
import { createApp } from './app.ts';
import { createContext, openConfiguredDatabase } from './context.ts';
import { logger } from './logger.ts';

const log = logger('serveur');

let config;
try {
  config = loadConfig();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}

const ctx = createContext(config, await openConfiguredDatabase(config));
log.info(`base de données : ${ctx.handle.kind === 'postgres' ? 'PostgreSQL (DATABASE_URL)' : config.dbPath}`);
const app = createApp(ctx);
const server = app.listen(config.PORT, config.HOST, () => {
  log.info(`HoloVault API sur http://${config.HOST}:${config.PORT}`);
  log.info(
    config.ebayConfigured ? 'eBay France : activé' : 'eBay France : NON configuré — aucun prix du marché français ne sera relevé (voir backend/.env.example)',
  );
});

if (config.SCHEDULER_ENABLED) await ctx.scheduler.start();
else if (config.NODE_ENV === 'production' && config.MARKET_FALLBACK) ctx.scheduler.startFallback();

const send = () => ctx.push && void flushPush(ctx.repos.push, ctx.push).catch(() => log.warn('Envoi push différé'));
const timer = ctx.push ? setInterval(send, 30000) : undefined;
send();
async function shutdown(signal: string) {
  log.info(`arrêt (${signal})`);
  clearInterval(timer);
  ctx.scheduler.stop();
  ctx.events.close();
  server.close();
  await ctx.handle.close();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
