// Planificateur : cycle de marché toutes les MARKET_REFRESH_MINUTES (5 min par défaut),
// catalogue toutes les CATALOG_REFRESH_HOURS, recalcul de l'indice, nettoyage des sessions.
// Une tâche ne se chevauche jamais avec elle-même ; une erreur n'arrête jamais le planificateur.
import {selection} from './outcomes.ts'
import type { Config } from '../config.ts';
import { logger } from '../logger.ts';
import type { CardsRepo } from '../repos/cardsRepo.ts';
import type { MarketRepo } from '../repos/marketRepo.ts';
import type { PricesRepo } from '../repos/pricesRepo.ts';
import type { ProvidersRepo } from '../repos/providersRepo.ts';
import type { UsersRepo } from '../repos/usersRepo.ts';
import type { CatalogSync } from './catalogSync.ts';
import type { EventBus } from './events.ts';
import { computeMarketIndex } from './marketIndex.ts';
import type { MarketView } from './marketView.ts';
import type { CycleResult, PriceRefresh } from './priceRefresh.ts';

const log = logger('planificateur');

export interface SchedulerDeps {
  config: Config;
  catalog: CatalogSync;
  priceRefresh: PriceRefresh;
  cards: CardsRepo;
  prices: PricesRepo;
  market: MarketRepo;
  providers: ProvidersRepo;
  users: UsersRepo;
  view: MarketView;
  events: EventBus;
  prefetchImages?: () => Promise<void>;
}

export function createScheduler(d: SchedulerDeps) {
  const running = new Set<string>();
  const timers: NodeJS.Timeout[] = [];
  let nextMarketAt: string | null = null;
  let lastCycle: (CycleResult & { at: string }) | null = null;

  async function exclusive<T>(name: string, fn: () => Promise<T>): Promise<T | undefined> {
    if (running.has(name)) return undefined;
    running.add(name);
    try {
      return await fn();
    } catch (e) {
      log.error(`tâche ${name} en échec`, e);
      return undefined;
    } finally {
      running.delete(name);
    }
  }

  async function rebuildIndex() {
    const since = new Date(Date.now() - 800 * 864e5).toISOString();
    const rows = computeMarketIndex(await d.prices.dailyMedians('raw', since));
    await d.market.replaceIndex(rows);
  }

  const jobs = {
    catalog: () =>
      exclusive('catalog', async () => {
        const r = await d.catalog.run();
        d.view.invalidate();
        d.events.emit({ type: 'catalog:updated', at: new Date().toISOString() });
        if (d.config.IMAGE_PREFETCH && d.prefetchImages) void d.prefetchImages();
        return r;
      }),

    market: () =>
      exclusive('market', async () => {
        if (d.config.DATABASE_URL && !(await d.providers.claimMarket(Date.now(), d.config.MARKET_REFRESH_MINUTES)))
          return { status: 'skipped' as const, reason: 'cycle_recent' as const };
        await d.prices.purgeExpired();
        const r = await d.priceRefresh.runCycle();
        lastCycle = { ...r, at: new Date().toISOString() };
        if (r.status !== 'skipped' && r.refreshed > 0) {
          await rebuildIndex();
          d.view.invalidate();
          if(!d.config.DEMO_MODE&&!(await d.market.recorded(lastCycle.at.slice(0,10))))await d.market.record(selection(await d.view.rows()))
          d.events.emit({ type: 'market:updated', at: lastCycle.at, refreshed: r.refreshed });
        } else d.events.emit({ type: 'status', at: lastCycle.at });
        if (r.status === 'skipped') log.debug(`cycle de marché ignoré : ${r.reason}`);
        else log.info(`cycle de marché : ${r.refreshed} cartes relevées, ${r.failed} échecs, ${r.calls} appels`);
        return r;
      }),

    index: () => exclusive('index', rebuildIndex),
    housekeeping: () =>
      exclusive('housekeeping', async () => {
        await d.users.purgeExpiredSessions();
        const removed = await d.prices.compactHistory();
        if (removed) log.info(`historique compacté : ${removed} relevés intermédiaires retirés`);
      }),
  };

  /** Relevé immédiat d'une carte sans relevé récent (fiche ouverte, comparaison) ; prévient les navigateurs ensuite. */
  async function requestCard(id: string) {
    const card = await d.cards.get(id);
    if (!card) return false;
    const req = await d.priceRefresh.requestCard(card);
    if (!req) return false;
    void req.done.then(() => {
      d.view.invalidate();
      d.events.emit({ type: 'market:updated', at: new Date().toISOString(), refreshed: 1 });
    });
    return true;
  }

  return {
    jobs,
    rebuildIndex,
    requestCard,
    state: () => ({ running: [...running], nextMarketAt, lastCycle }),

    startFallback() {
      if (!d.config.DATABASE_URL || !d.config.ebayConfigured || d.config.DEMO_MODE) return;
      const check = async () => {
        const last = await d.providers.lastJob('market');
        const interval=d.config.MARKET_REFRESH_MINUTES*60000
        const due=last?Date.parse(last.started_at)+interval:Date.now()
        nextMarketAt=new Date(due).toISOString()
        if(Date.now()>=due){
          if(last?.status==='running'&&Date.now()-Date.parse(last.started_at)<3600000)return
          await jobs.market()
          nextMarketAt=new Date(Date.now()+interval).toISOString()
        }
      };
      const tick = () => void check().catch((e) => log.error('Secours de collecte', e));
      const timer = setInterval(tick, 60000);
      timer.unref();
      timers.push(timer);
      tick();
    },
    async start() {
      await d.providers.closeStaleJobs();
      const marketMs = d.config.MARKET_REFRESH_MINUTES * 6e4;
      const catalogMs = d.config.CATALOG_REFRESH_HOURS * 3600e3;

      // Catalogue : au démarrage s'il est vide ou périmé, puis à intervalle régulier
      const lastCatalog = await d.providers.lastJob('catalog', 'ok');
      const catalogAge = lastCatalog ? Date.now() - Date.parse(lastCatalog.started_at) : Infinity;
      const empty = (await d.cards.count()) === 0;
      const firstCatalog = async () => {
        if (empty || catalogAge > catalogMs) await jobs.catalog();
        else if (d.config.IMAGE_PREFETCH && d.prefetchImages) void d.prefetchImages();
      };

      const tickMarket = async () => {
        nextMarketAt = new Date(Date.now() + marketMs).toISOString();
        await jobs.market();
      };

      void firstCatalog().then(tickMarket);
      timers.push(setInterval(tickMarket, marketMs));
      timers.push(setInterval(() => void jobs.catalog(), catalogMs));
      timers.push(setInterval(() => void jobs.housekeeping(), 3600e3));
      timers.forEach((t) => t.unref());
      log.info(`relevé du marché toutes les ${d.config.MARKET_REFRESH_MINUTES} min, catalogue toutes les ${d.config.CATALOG_REFRESH_HOURS} h`);
    },

    stop() {
      timers.splice(0).forEach(clearInterval);
    },
  };
}
export type Scheduler = ReturnType<typeof createScheduler>;
