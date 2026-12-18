import type { DB } from '../db/index.ts';
export function pushRepo(db: DB) {
  return {
    save: (user_id: number, endpoint: string, keys_json: string) =>
      db
        .insertInto('push_devices')
        .values({ endpoint, user_id, keys_json, pending: 0 })
        .onConflict((o) => o.column('endpoint').doUpdateSet({ user_id, keys_json, pending: 0 }))
        .execute(),
    remove: (user: number, endpoint: string) => db.deleteFrom('push_devices').where('user_id', '=', user).where('endpoint', '=', endpoint).execute(),
    mark: (user: number, endpoint: string) =>
      db.updateTable('push_devices').set({ pending: 1 }).where('user_id', '=', user).where('endpoint', '=', endpoint).execute(),
    claim: () => db.updateTable('push_devices').set({ pending: 0 }).where('pending', '=', 1).returningAll().execute(),
  };
}
