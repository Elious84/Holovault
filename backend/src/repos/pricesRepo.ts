import {alertsRepo} from './alertsRepo.ts';
import { sql } from 'kysely';
import type { DB } from '../db/index.ts';
import type { Deal, ListingsSampleTable, PriceLatest, Segment } from '../db/schema.ts';
import type { PriceStats } from '../providers/ebayParse.ts';

export interface SnapshotInput extends PriceStats {
  segment: Segment;
  offers_total: number | null;
}

export interface HistoryPoint {
  t: string;
  median: number | null;
  min: number | null;
  max: number | null;
  p25: number | null;
  p75: number | null;
  offers: number;
}

const DAY = 864e5;
const PERIODS: Record<string, number> = { '24h': 1, '7d': 7, '30d': 30, '1y': 365 };

export function pricesRepo(db: DB) {
  /** Médiane de référence il y a `days` jours : dernier relevé entre J-1,5×days et J-days. */
  async function referenceMedian(cardId: string, segment: Segment, nowMs: number, days: number) {
    const to = new Date(nowMs - days * DAY).toISOString();
    const from = new Date(nowMs - days * 1.5 * DAY - DAY).toISOString();
    const r = await db
      .selectFrom('price_snapshots')
      .select('price_median')
      .where('card_id', '=', cardId)
      .where('segment', '=', segment)
      .where('price_median', 'is not', null)
      .where('captured_at', '<=', to)
      .where('captured_at', '>=', from)
      .orderBy('captured_at', 'desc')
      .limit(1)
      .executeTakeFirst();
    return r?.price_median ?? null;
  }

  return {
    /** Enregistre un relevé complet (tous les états) dans une transaction : historique + dernier état + échantillon. */
    async saveRefresh(
      cardId: string,
      capturedAt: string,
      langMethod: string,
      stats: SnapshotInput[],
      sample: Omit<ListingsSampleTable, 'card_id' | 'captured_at'>[],
      deals: Omit<Deal, 'card_id' | 'captured_at'>[] = [],
      notify?:(repo:ReturnType<typeof alertsRepo>)=>Promise<{to:string;text:string}[]>,
    ) {
      const nowMs = new Date(capturedAt).getTime();
      const changes = new Map<Segment, Record<string, number | null>>();
      for (const s of stats) {
        const c: Record<string, number | null> = {};
        for (const [k, days] of Object.entries(PERIODS)) {
          const ref = s.price_median ? await referenceMedian(cardId, s.segment, nowMs, days) : null;
          c[k] = ref && s.price_median ? s.price_median / ref - 1 : null;
        }
        changes.set(s.segment, c);
      }
      return db.transaction().execute(async (trx) => {
        for (const s of stats) {
          const { offers_total, segment, ...p } = s;
          await trx
            .insertInto('price_snapshots')
            .values({ card_id: cardId, source: 'ebay_fr', segment, captured_at: capturedAt, currency: 'EUR', lang_method: langMethod, ...p })
            .execute();
          const c = changes.get(segment) ?? {};
          const row = {
            card_id: cardId,
            segment,
            source: 'ebay_fr',
            captured_at: capturedAt,
            offers_total,
            lang_method: langMethod,
            change_24h: c['24h'] ?? null,
            change_7d: c['7d'] ?? null,
            change_30d: c['30d'] ?? null,
            change_1y: c['1y'] ?? null,
            ...p,
          };
          await trx
            .insertInto('price_latest')
            .values(row)
            .onConflict((oc) => oc.columns(['card_id', 'segment']).doUpdateSet(row))
            .execute();
        }
        // états absents de ce relevé : plus aucune annonce, le dernier état passe à 0 offre (l'historique reste)
        const present = stats.map((s) => s.segment);
        let q = trx.updateTable('price_latest').set({ offers: 0, captured_at: capturedAt }).where('card_id', '=', cardId);
        if (present.length) q = q.where('segment', 'not in', present);
        await q.execute();
        await trx.deleteFrom('deals').where('card_id', '=', cardId).execute();
        if (deals.length)
          await trx
            .insertInto('deals')
            .values(deals.map((d) => ({ ...d, card_id: cardId, captured_at: capturedAt })))
            .execute();
        await trx.deleteFrom('listings_sample').where('card_id', '=', cardId).execute();
        if (sample.length) {
          await trx
            .insertInto('listings_sample')
            .values(sample.map((x) => ({ ...x, card_id: cardId, captured_at: capturedAt })))
            .onConflict((oc) => oc.columns(['card_id', 'item_id']).doNothing())
            .execute();
        }
        return notify ? notify(alertsRepo(trx)) : [];
      });
    },

    deals(
      q: { set?: string; rarity?: string; segment?: Segment; max?: number; discount: number; sort: 'price' | 'discount' | 'recent' },
      since: string,
      now: string,
    ) {
      let query = db
        .selectFrom('deals')
        .innerJoin('cards', 'cards.id', 'deals.card_id')
        .innerJoin('sets', 'sets.id', 'cards.set_id')
        .selectAll('deals')
        .select(['cards.name', 'sets.name as extension', 'cards.rarity'])
        .where('discount', '>=', q.discount)
        .where('captured_at', '>', since)
        .where('captured_at', '<=', now)
        .where((eb) => eb.or([eb('ends_at', 'is', null), eb('ends_at', '>', now)]));
      if (q.set) query = query.where('cards.set_id', '=', q.set);
      if (q.rarity) query = query.where('cards.rarity', '=', q.rarity);
      if (q.segment) query = query.where('segment', '=', q.segment);
      if (q.max !== undefined) query = query.where('price', '<=', q.max);
      return query
        .orderBy(q.sort === 'recent' ? 'captured_at' : q.sort, q.sort === 'price' ? 'asc' : 'desc')
        .orderBy('item_id')
        .execute();
    },
    latestFor(cardId: string): Promise<PriceLatest[]> {
      return db.selectFrom('price_latest').selectAll().where('card_id', '=', cardId).execute();
    },

    allLatest(segment: Segment): Promise<PriceLatest[]> {
      return db.selectFrom('price_latest').selectAll().where('segment', '=', segment).execute();
    },

    sample(cardId: string) {
      return db.selectFrom('listings_sample').selectAll().where('card_id', '=', cardId).orderBy('price', 'asc').execute();
    },

    async history(cardId: string, segment: Segment, sinceIso: string | null): Promise<HistoryPoint[]> {
      let q = db
        .selectFrom('price_snapshots')
        .select(['captured_at', 'price_median', 'price_min', 'price_max', 'price_p25', 'price_p75', 'offers'])
        .where('card_id', '=', cardId)
        .where('segment', '=', segment);
      if (sinceIso) q = q.where('captured_at', '>=', sinceIso);
      const rows = await q.orderBy('captured_at', 'asc').execute();
      return rows.map((r) => ({
        t: r.captured_at,
        median: r.price_median,
        min: r.price_min,
        max: r.price_max,
        p25: r.price_p25,
        p75: r.price_p75,
        offers: r.offers,
      }));
    },

    /** Dernière médiane connue de chaque carte pour chaque jour (base de l'indice de marché). */
    async dailyMedians(segment: Segment, sinceIso: string) {
      const rows = await sql<{ card_id: string; day: string; median: number }>`
        SELECT s.card_id, substr(s.captured_at, 1, 10) AS day, s.price_median AS median
        FROM price_snapshots s
        JOIN (
          SELECT card_id, substr(captured_at, 1, 10) AS day, max(captured_at) AS last
          FROM price_snapshots
          WHERE segment = ${segment} AND price_median IS NOT NULL AND captured_at >= ${sinceIso}
          GROUP BY card_id, substr(captured_at, 1, 10)
        ) l ON l.card_id = s.card_id AND l.last = s.captured_at
        WHERE s.segment = ${segment} AND s.price_median IS NOT NULL
      `.execute(db);
      return rows.rows;
    },

    /**
     * Garde la base compacte (Supabase gratuit : 500 Mo) sans perdre la courbe :
     * au-delà de 30 jours, un relevé par carte, état et jour ; au-delà de 180 jours, un par semaine.
     */
    async compactHistory(nowMs = Date.now()) {
      const d30 = new Date(nowMs - 30 * DAY).toISOString();
      const d180 = new Date(nowMs - 180 * DAY).toISOString();
      const daily = await sql`
        DELETE FROM price_snapshots WHERE captured_at < ${d30} AND captured_at >= ${d180} AND id NOT IN (
          SELECT max(id) FROM price_snapshots WHERE captured_at < ${d30} AND captured_at >= ${d180}
          GROUP BY card_id, segment, substr(captured_at, 1, 10)
        )`.execute(db);
      // Semaine = numéro de jour depuis une date fixe, divisé par 7 (même calcul en SQLite et PostgreSQL)
      const weekly = await sql`
        DELETE FROM price_snapshots WHERE captured_at < ${d180} AND id NOT IN (
          SELECT max(id) FROM price_snapshots WHERE captured_at < ${d180}
          GROUP BY card_id, segment, substr(captured_at, 1, 4), (CAST(substr(captured_at, 6, 2) AS INTEGER) * 31 + CAST(substr(captured_at, 9, 2) AS INTEGER)) / 7
        )`.execute(db);
      return Number(daily.numAffectedRows ?? 0) + Number(weekly.numAffectedRows ?? 0);
    },

    async snapshotStats() {
      const r = await db
        .selectFrom('price_snapshots')
        .select((eb) => [eb.fn.countAll<number>().as('n'), eb.fn.min('captured_at').as('first'), eb.fn.max('captured_at').as('last')])
        .executeTakeFirst();
      return { count: Number(r?.n ?? 0), first: (r?.first as string | null) ?? null, last: (r?.last as string | null) ?? null };
    },
  };
}
export type PricesRepo = ReturnType<typeof pricesRepo>;
