import type { DB } from '../db/index.ts';
import type { Card, CardSet, NewCard, SetsTable } from '../db/schema.ts';

export function cardsRepo(db: DB) {
  return {
    async upsertSet(s: SetsTable) {
      await db
        .insertInto('sets')
        .values(s)
        .onConflict((oc) => oc.column('id').doUpdateSet({ ...s }))
        .execute();
    },

    async upsertCard(c: NewCard) {
      const { in_universe, price_checked_at: _p, price_status: _s, ...rest } = c;
      await db
        .insertInto('cards')
        .values(c)
        .onConflict((oc) =>
          oc.column('id').doUpdateSet((eb) => ({
            ...rest,
            // une carte ajoutée par un utilisateur entre dans l'univers si sa rareté y est suivie, jamais l'inverse
            in_universe: in_universe ? 1 : eb.ref('cards.in_universe'),
          })),
        )
        .execute();
    },

    getSet(id: string): Promise<CardSet | undefined> {
      return db.selectFrom('sets').selectAll().where('id', '=', id).executeTakeFirst();
    },

    allSets(): Promise<CardSet[]> {
      return db.selectFrom('sets').selectAll().execute();
    },

    get(id: string): Promise<Card | undefined> {
      return db.selectFrom('cards').selectAll().where('id', '=', id).executeTakeFirst();
    },

    all(): Promise<Card[]> {
      return db.selectFrom('cards').selectAll().execute();
    },

    async catalogFreshness(): Promise<Map<string, string>> {
      const rows = await db.selectFrom('cards').select(['id', 'catalog_updated_at']).execute();
      return new Map(rows.map((r) => [r.id, r.catalog_updated_at]));
    },

    async count() {
      const r = await db.selectFrom('cards').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirst();
      return Number(r?.n ?? 0);
    },

    /** Empreinte bon marché des données affichées : change dès qu'une carte est relevée ou importée. */
    async dataVersion() {
      const r = await db
        .selectFrom('cards')
        .select((eb) => [eb.fn.countAll<number>().as('n'), eb.fn.max('price_checked_at').as('p'), eb.fn.max('catalog_updated_at').as('c')])
        .executeTakeFirst();
      return `${r?.n ?? 0}|${r?.p ?? ''}|${r?.c ?? ''}`;
    },

    async countUnchecked() {
      const r = await db
        .selectFrom('cards')
        .select((eb) => eb.fn.countAll<number>().as('n'))
        .where('in_universe', '=', 1)
        .where('price_checked_at', 'is', null)
        .executeTakeFirst();
      return Number(r?.n ?? 0);
    },

    /** Cartes à relever en priorité : suivies par un utilisateur et anciennes, puis jamais relevées, puis les plus anciennes. */
    async pickForPriceRefresh(limit: number, watchedMinAgeIso: string): Promise<Card[]> {
      const watched = await db
        .selectFrom('cards')
        .selectAll('cards')
        .where((eb) => eb.exists(eb.selectFrom('watchlist').select('watchlist.card_id').whereRef('watchlist.card_id', '=', 'cards.id')))
        .where((eb) => eb.or([eb('price_checked_at', 'is', null), eb('price_checked_at', '<', watchedMinAgeIso)]))
        .orderBy((eb) => eb.case().when('price_checked_at', 'is', null).then(0).else(1).end(), 'asc')
        .orderBy('price_checked_at', 'asc')
        .orderBy('id','asc')
        // Réserver une partie du cycle au catalogue même avec de grandes collections.
        .limit(Math.ceil(limit/2))
        .execute();
      if (watched.length >= limit) return watched;
      const ids = watched.map((c) => c.id);
      let q = db.selectFrom('cards').selectAll().where('in_universe', '=', 1);
      if (ids.length) q = q.where('id', 'not in', ids);
      const rest = await q
        .orderBy((eb) => eb.case().when('price_checked_at', 'is', null).then(0).else(1).end(), 'asc')
        .orderBy('price_checked_at', 'asc')
        .orderBy('id','asc')
        .limit(limit - watched.length)
        .execute();
      return [...watched, ...rest];
    },

    async markChecked(id: string, status: 'ok' | 'no_listings' | 'error', at: string) {
      await db.updateTable('cards').set({ price_checked_at: at, price_status: status }).where('id', '=', id).execute();
    },

    async search(text: string, limit = 30): Promise<Card[]> {
      const like = `%${text.replace(/[%_]/g, '').toLowerCase()}%`;
      return db
        .selectFrom('cards')
        .selectAll()
        .where((eb) => eb.or([eb(eb.fn('lower', ['name']), 'like', like), eb(eb.fn('lower', ['id']), 'like', like)]))
        .limit(limit)
        .execute();
    },
  };
}
export type CardsRepo = ReturnType<typeof cardsRepo>;
