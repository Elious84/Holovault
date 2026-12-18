// Assemblage des dépendances (dépôts, fournisseurs, services). Un seul endroit à modifier pour
// changer de base de données ou de fournisseur ; les tests construisent leur propre contexte.
import {ledgerRepo} from './repos/ledgerRepo.ts'
import {pushRepo} from './repos/pushRepo.ts'
import {pushProvider} from './providers/push.ts'
import { alertsRepo } from './repos/alertsRepo.ts';
import { createMailer } from './providers/smtp.ts';
import path from 'node:path';
import type { Config } from './config.ts';
import { openDatabase, type DbHandle } from './db/index.ts';
import { EbayClient } from './providers/ebay.ts';
import { TcgdexClient } from './providers/tcgdex.ts';
import { cardsRepo } from './repos/cardsRepo.ts';
import { marketRepo } from './repos/marketRepo.ts';
import { pricesRepo } from './repos/pricesRepo.ts';
import { providersRepo } from './repos/providersRepo.ts';
import { usersRepo } from './repos/usersRepo.ts';
import { watchlistRepo } from './repos/watchlistRepo.ts';
import { createCatalogSync } from './services/catalogSync.ts';
import { createEventBus } from './services/events.ts';
import { createImageCache } from './services/imageCache.ts';
import { createMarketView } from './services/marketView.ts';
import { createPriceRefresh } from './services/priceRefresh.ts';
import { createScheduler } from './services/scheduler.ts';
import { createSessions } from './auth/sessions.ts';

/** Base de la configuration : Supabase/PostgreSQL si DATABASE_URL, sinon le fichier SQLite local. */
export const openConfiguredDatabase = (config: Config) =>
  openDatabase(config.DATABASE_URL ? { url: config.DATABASE_URL, schema: config.DATABASE_SCHEMA } : { file: config.dbPath });

export function createContext(config: Config, handle: DbHandle) {
  const { db } = handle;
  const mailer = createMailer(config);
  const repos = {
    ledger:ledgerRepo(db),
    push:pushRepo(db),
    alerts: alertsRepo(db),
    cards: cardsRepo(db),
    prices: pricesRepo(db),
    providers: providersRepo(db),
    users: usersRepo(db),
    watchlist: watchlistRepo(db),
    market: marketRepo(db),
  };
  const tcgdex = new TcgdexClient(config.TCGDEX_API_BASE);

  // Le compteur de quota est branché après la création du service de relevé
  let onEbayCall = () => {};
  // En démonstration, aucun relevé réel ne doit se mêler à l'historique simulé
  const ebay =
    config.ebayConfigured && !config.DEMO_MODE
      ? new EbayClient({
          clientId: config.EBAY_CLIENT_ID as string,
          clientSecret: config.EBAY_CLIENT_SECRET as string,
          apiBase: config.EBAY_API_BASE,
          categoryId: config.EBAY_CATEGORY_ID, deliveryZip:config.EBAY_DELIVERY_ZIP,
          onCall: () => onEbayCall(),
        })
      : null;

  const priceRefresh = createPriceRefresh({ mailer, ebay, cards: repos.cards, prices: repos.prices, providers: repos.providers, config });
  onEbayCall = () => priceRefresh.countCall();

  const catalog = createCatalogSync({ tcgdex, cards: repos.cards, providers: repos.providers, rarities: config.RARITIES });
  const view = createMarketView(repos.cards, repos.prices);
  const events = createEventBus();
  const images = createImageCache(path.join(config.DATA_DIR, 'images'), config.IMAGE_CACHE_MAX_MB);
  const sessions = createSessions(repos.users, { days: config.SESSION_DAYS, secure: config.NODE_ENV === 'production' });

  const scheduler = createScheduler({
    config,
    catalog,
    priceRefresh,
    view,
    events,
    ...repos,
    prefetchImages: async () => {
      const rows = await view.rows();
      const ranked = [...rows].sort((a, b) => (b.score.score ?? -1) - (a.score.score ?? -1));
      await images.prefetch(ranked.filter((r) => r.image).map((r) => `${r.image}/low.webp`));
    },
  });

  return { push:pushProvider(config),mailer, config, db, handle, repos, tcgdex, ebay, priceRefresh, catalog, view, events, images, sessions, scheduler };
}
export type AppContext = ReturnType<typeof createContext>;
