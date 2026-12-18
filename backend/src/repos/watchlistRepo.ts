// Cartes suivies : toujours filtrées par user_id (aucune lecture croisée entre comptes).
import type { DB } from '../db/index.ts';
import type { Segment, WatchItem } from '../db/schema.ts';

export interface WatchPatch {
  segment?: Segment;
  buy_price?: number | null;
  quantity?: number;
  alert_below?: number | null;
  note?: string | null;
}

export function watchlistRepo(db: DB) {
  return {
    list(userId: number): Promise<WatchItem[]> {
      return db.selectFrom('watchlist').selectAll().where('user_id', '=', userId).orderBy('added_at', 'desc').execute();
    },
    get(userId: number, cardId: string) {
      return db.selectFrom('watchlist').selectAll().where('user_id', '=', userId).where('card_id', '=', cardId).executeTakeFirst();
    },
    async add(userId: number, cardId: string, priceAtAdd: number | null, patch: WatchPatch = {}) {
      await db
        .insertInto('watchlist')
        .values({
          user_id: userId,
          card_id: cardId,
          added_at: new Date().toISOString(),
          price_at_add: priceAtAdd,
          segment: patch.segment ?? 'raw',
          buy_price: patch.buy_price ?? null,
          quantity: patch.quantity ?? 1,
          alert_below: patch.alert_below ?? null,
          note: patch.note ?? null,
        })
        .onConflict((oc) => oc.columns(['user_id', 'card_id']).doNothing())
        .execute();
      return this.get(userId, cardId);
    },
    async update(userId: number, cardId: string, patch: WatchPatch) {
      if (!Object.keys(patch).length) return this.get(userId, cardId);
      const prev = await this.get(userId, cardId);
      const reset = (patch.segment !== undefined && patch.segment !== prev?.segment) || (patch.alert_below !== undefined && patch.alert_below !== prev?.alert_below);
      await db
        .updateTable('watchlist')
        .set({ ...patch, ...(patch.segment!==undefined && patch.segment!==prev?.segment?{price_at_add:null}:{}), ...(reset ? { below_active: 0 } : {}) })
        .where('user_id', '=', userId)
        .where('card_id', '=', cardId)
        .execute();
      return this.get(userId, cardId);
    },
    async remove(userId: number, cardId: string) {
      const r = await db.deleteFrom('watchlist').where('user_id', '=', userId).where('card_id', '=', cardId).executeTakeFirst();
      return Number(r.numDeletedRows) > 0;
    },
  };
}
export type WatchlistRepo = ReturnType<typeof watchlistRepo>;
