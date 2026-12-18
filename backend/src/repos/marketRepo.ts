import type { Database } from '../db/schema.ts';
import { sql } from 'kysely';
import type { DB } from '../db/index.ts';
import type { MarketIndexTable } from '../db/schema.ts';

export function marketRepo(db: DB) {
  return {
    results: () => db.selectFrom('outcomes').where('cohort', 'not like', 'archive%').selectAll().execute(),
    recorded: (day: string) => db.selectFrom('outcomes').where('cohort', 'not like', 'archive%').select('day').where('day', '=', day).executeTakeFirst(),
    async record(rows: Database['outcomes'][]) {
      if (!rows.length) return;
      await db.transaction().execute(async (tx) => {
        if (await tx.selectFrom('outcomes').where('cohort', 'not like', 'archive%').select('day').where('day', '=', rows[0]!.day).executeTakeFirst()) return;
        for (let i = 0; i < rows.length; i += 50)
          await tx
            .insertInto('outcomes')
            .values(rows.slice(i, i + 50))
            .onConflict((o) => o.doNothing())
            .execute();
      });
    },
    async replaceIndex(rows: MarketIndexTable[]) {
      await db.transaction().execute(async (trx) => {
        await trx.deleteFrom('market_index').execute();
        for (let i = 0; i < rows.length; i += 200) {
          await trx
            .insertInto('market_index')
            .values(rows.slice(i, i + 200).map((r) => ({ ...r, separated: 1 })))
            .execute();
        }
      });
    },
    index(sinceDay: string | null) {
      let q = db.selectFrom('market_index').selectAll().where('separated', '=', 1);
      if (sinceDay) q = q.where('day', '>=', sinceDay);
      return q.orderBy('day', 'asc').execute();
    },
    async addView(cardId: string) {
      const day = new Date().toISOString().slice(0, 10);
      await db
        .insertInto('card_views')
        .values({ card_id: cardId, day, views: 1 })
        .onConflict((oc) => oc.columns(['card_id', 'day']).doUpdateSet({ views: sql`card_views.views + 1` }))
        .execute();
    },
    mostViewed(sinceDay: string, limit: number) {
      return db
        .selectFrom('card_views')
        .select(['card_id', (eb) => eb.fn.sum<number>('views').as('views')])
        .where('day', '>=', sinceDay)
        .groupBy('card_id')
        .orderBy('views', 'desc')
        .limit(limit)
        .execute();
    },
  };
}
export type MarketRepo = ReturnType<typeof marketRepo>;
