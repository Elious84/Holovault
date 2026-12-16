// Synchronisation du catalogue français (TCGdex) : extensions, cartes, numéros, raretés, visuels officiels.
// Ne touche jamais aux prix ni aux données utilisateurs.
import { pool } from '../providers/http.ts';
import type { TcgdexCard, TcgdexClient, TcgdexSet } from '../providers/tcgdex.ts';
import type { CardsRepo } from '../repos/cardsRepo.ts';
import type { ProvidersRepo } from '../repos/providersRepo.ts';
import { logger } from '../logger.ts';

const log = logger('catalogue');
const STALE_MS = 7 * 864e5; // détails d'une carte relus au plus une fois par semaine

export interface CatalogDeps {
  tcgdex: TcgdexClient;
  cards: CardsRepo;
  providers: ProvidersRepo;
  rarities: string[];
}

export function createCatalogSync({ tcgdex, cards, providers, rarities }: CatalogDeps) {
  const setCache = new Map<string, Promise<TcgdexSet | null>>();

  async function ensureSet(id: string) {
    if (!setCache.has(id)) {
      setCache.set(
        id,
        (async () => {
          const existing = await cards.getSet(id);
          if (existing && Date.now() - new Date(existing.updated_at).getTime() < STALE_MS) return null;
          const s = await tcgdex.getSet(id);
          await cards.upsertSet({
            id: s.id,
            name: s.name,
            serie_id: s.serie?.id ?? null,
            serie_name: s.serie?.name ?? null,
            release_date: s.releaseDate ?? null,
            card_count_official: s.cardCount?.official ?? null,
            card_count_total: s.cardCount?.total ?? null,
            logo_url: s.logo ?? null,
            symbol_url: s.symbol ?? null,
            updated_at: new Date().toISOString(),
          });
          return s;
        })(),
      );
    }
    await setCache.get(id);
  }

  /** Enregistre une carte TCGdex FR. inUniverse = rareté suivie automatiquement. */
  async function saveCard(c: TcgdexCard, inUniverse: boolean) {
    await ensureSet(c.set.id);
    await cards.upsertCard({
      id: c.id,
      lang: 'fr',
      name: c.name,
      local_id: c.localId,
      set_id: c.set.id,
      rarity: c.rarity ?? null,
      category: c.category ?? null,
      illustrator: c.illustrator ?? null,
      types_json: JSON.stringify(c.types ?? []),
      hp: typeof c.hp === 'number' ? c.hp : null,
      image_base: c.image ?? null, // visuel FR officiel ; absent = pas de visuel français publié
      in_universe: inUniverse ? 1 : 0,
      catalog_updated_at: new Date().toISOString(),
    });
  }

  return {
    /** Ajoute (ou rafraîchit) une carte hors univers, ex. trouvée par la recherche puis suivie. */
    async importCard(id: string) {
      const c = await tcgdex.getCard(id);
      await saveCard(c, rarities.includes(c.rarity ?? ''));
      return c;
    },

    async run() {
      const jobId = await providers.startJob('catalog');
      setCache.clear();
      try {
        const lists = await pool(rarities, 3, (r) => tcgdex.listByRarity(r));
        const failedRarities = rarities.filter((_, i) => lists[i]?.status === 'rejected');
        const ids = [...new Set(lists.flatMap((l) => (l.status === 'fulfilled' ? l.value.map((c) => c.id) : [])))];
        const fresh = await cards.catalogFreshness();
        const todo = ids.filter((id) => {
          const at = fresh.get(id);
          return !at || Date.now() - new Date(at).getTime() > STALE_MS;
        });
        log.info(`${ids.length} cartes FR dans l'univers, ${todo.length} à lire`);
        const res = await pool(todo, 8, async (id) => saveCard(await tcgdex.getCard(id), true));
        const failed = res.filter((r) => r.status === 'rejected').length;
        if (failed || failedRarities.length) {
          await providers.failure('tcgdex', `${failed} cartes et ${failedRarities.length} raretés illisibles`, null);
        } else await providers.success('tcgdex');
        const status = failedRarities.length === rarities.length ? 'error' : failed || failedRarities.length ? 'partial' : 'ok';
        await providers.finishJob(jobId, status, { universe: ids.length, read: todo.length, failed, failedRarities });
        log.info(`catalogue : ${todo.length - failed} cartes mises à jour, ${failed} échecs`);
        return { universe: ids.length, updated: todo.length - failed, failed };
      } catch (e) {
        await providers.failure('tcgdex', (e as Error).message, null);
        await providers.finishJob(jobId, 'error', { error: (e as Error).message });
        throw e;
      }
    },
  };
}
export type CatalogSync = ReturnType<typeof createCatalogSync>;
