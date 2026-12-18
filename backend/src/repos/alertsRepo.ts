import { randomUUID } from 'node:crypto';
import { freshSince } from '../services/deals.ts';
import type { DB } from '../db/index.ts';
import type { NotificationRow } from '../db/schema.ts';

export function alertsRepo(db: DB) {
  return {
    searches: (user: number) => db.selectFrom('radars').select(['id', 'filters']).where('user_id', '=', user).execute(),
    save: (user_id: number, filters: string) =>
      db
        .insertInto('radars')
        .values({ id: randomUUID(), user_id, filters, created_at: new Date().toISOString() })
        .onConflict((o) => o.columns(['user_id', 'filters']).doNothing())
        .execute(),
    remove: (user: number, id: string) => db.deleteFrom('radars').where('user_id', '=', user).where('id', '=', id).execute(),
    async radar(card: string) {
      const rules = await db
        .selectFrom('radars')
        .innerJoin('users', 'users.id', 'radars.user_id')
        .leftJoin('alert_email', 'alert_email.user_id', 'users.id')
        .selectAll('radars')
        .select(['users.email', 'alert_email.email as opted'])
        .execute();
      const seen = rules.length ? await db.selectFrom('listings_sample').where('card_id', '=', card).select(['item_id', 'first_seen', 'captured_at']).execute() : [];
      return { rules, first: new Map(seen.map((x) => [x.item_id, x.first_seen ?? x.captured_at])) };
    },
    async list(user: number, email: string) {
      const now = new Date();
      const rows = await db
        .selectFrom('notifications')
        .innerJoin('cards', 'cards.id', 'notifications.card_id')
        .leftJoin('deals', (j) =>
          j
            .onRef('deals.card_id', '=', 'notifications.card_id')
            .onRef('deals.url', '=', 'notifications.url')
            .on('deals.captured_at', '>', freshSince(now.getTime()))
            .on((eb) => eb.or([eb('deals.ends_at', 'is', null), eb('deals.ends_at', '>', now.toISOString())])),
        )
        .selectAll('notifications')
        .select('deals.url as live')
        .select('cards.name')
        .where('user_id', '=', user)
        .orderBy('created_at', 'desc')
        .execute();
      const items = rows.map(({ live, ...n }) => (n.threshold === null && !live ? { ...n, url: null, price: null } : n));
      const opt = await db.selectFrom('alert_email').select('email').where('user_id', '=', user).executeTakeFirst();
      return { items, email: opt?.email === email };
    },
    markRead: (user: number) => db.updateTable('notifications').set({ seen: 1 }).where('user_id', '=', user).execute(),
    async opt(user: number, email: string | null) {
      if (!email) return db.deleteFrom('alert_email').where('user_id', '=', user).execute();
      return db
        .insertInto('alert_email')
        .values({ user_id: user, email })
        .onConflict((o) => o.column('user_id').doUpdateSet({ email }))
        .execute();
    },
    watchers: (card: string) =>
      db
        .selectFrom('watchlist')
        .innerJoin('users', 'users.id', 'watchlist.user_id')
        .leftJoin('alert_email', 'alert_email.user_id', 'users.id')
        .selectAll('watchlist')
        .select(['users.email', 'alert_email.email as opted'])
        .where('card_id', '=', card)
        .execute(),
    active: (user: number, card: string, value: boolean) =>
      db
        .updateTable('watchlist')
        .set({ below_active: Number(value) })
        .where('user_id', '=', user)
        .where('card_id', '=', card)
        .execute(),
    add: async (row: Omit<NotificationRow, 'seen'>) => {
      const inserted = await db
        .insertInto('notifications')
        .values(row)
        .onConflict((o) => o.columns(['user_id', 'card_id', 'event_key']).doNothing())
        .returning('event_key')
        .executeTakeFirst();
      if (inserted) await db.updateTable('push_devices').set({ pending: 1 }).where('user_id', '=', row.user_id).execute();
      return inserted;
    },
  };
}
