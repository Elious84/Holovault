import type { DB } from '../db/index.ts';
import { fifo, type Trade } from '../services/fifo.ts';
function read(db: DB, user: number) {
  return db
    .selectFrom('trades')
    .innerJoin('cards', 'cards.id', 'trades.card_id')
    .selectAll('trades')
    .select('cards.name')
    .where('user_id', '=', user)
    .orderBy('day')
    .orderBy('trades.id')
    .execute();
}
export function ledgerRepo(db: DB) {
  return {
    list: async (user: number) => fifo(await read(db, user)),
    write: (user: number, action: Trade | number) =>
      db.transaction().execute(async (tx) => {
        // Sérialiser les vérifications de stock du compte, même pour une saisie antidatée.
        await tx
          .updateTable('users')
          .set((e) => ({ updated_at: e.ref('updated_at') }))
          .where('id', '=', user)
          .execute();
        if (typeof action === 'number') await tx.deleteFrom('trades').where('user_id', '=', user).where('id', '=', action).execute();
        else
          await tx
            .insertInto('trades')
            .values({ ...action, user_id: user })
            .execute();
        return fifo(await read(tx, user));
      }),
  };
}
