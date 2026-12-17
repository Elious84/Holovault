// Copie des données de marché (catalogue, prix relevés, historique) d'une base vers une autre,
// typiquement la base SQLite locale vers PostgreSQL/Supabase. Jamais de comptes ni de sessions.
import type { DB } from './index.ts';

export const MARKET_TABLES = [
  'sets',
  'cards',
  'price_latest',
  'price_snapshots',
  'listings_sample',
  'market_index',
  'card_views',
  'api_usage',
  'provider_status',
  'provider_meta',
] as const;

const BATCH = 500;

/** Copie table par table ; les lignes déjà présentes dans la cible sont laissées telles quelles. */
export async function copyMarketData(from: DB, to: DB, log: (msg: string) => void = () => {}) {
  const counts: Record<string, number> = {};
  for (const table of MARKET_TABLES) {
    if (table === 'price_snapshots') {
      // Pas de clé naturelle : on ne recopie l'historique que dans une cible vide, pour ne pas le dupliquer.
      const existing = await to.selectFrom('price_snapshots').select((eb) => eb.fn.countAll<number>().as('c')).executeTakeFirst();
      if (Number(existing?.c ?? 0) > 0) {
        log('price_snapshots : historique déjà présent dans la cible, ignoré');
        counts[table] = 0;
        continue;
      }
    }
    const rows = (await from.selectFrom(table).selectAll().execute()) as Record<string, unknown>[];
    let n = 0;
    for (let i = 0; i < rows.length; i += BATCH) {
      // Les identifiants auto-incrémentés sont réattribués par la cible.
      const batch = rows.slice(i, i + BATCH).map((r) => (table === 'price_snapshots' ? { ...r, id: undefined } : r));
      if (table === 'price_snapshots') {
        await to.insertInto(table).values(batch as never).execute();
      } else {
        await to.insertInto(table).values(batch as never).onConflict((oc) => oc.doNothing()).execute();
      }
      n += batch.length;
    }
    counts[table] = n;
    log(`${table} : ${n}`);
  }
  return counts;
}
