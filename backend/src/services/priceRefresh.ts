import { fingerprint } from '../services/review.ts';
import { verifyCandidates } from './verification.ts';
import { recordAlerts } from './alerts.ts';
import { evidence } from './confidence.ts';
import { freshSince, independentOffers, comparableKey } from './deals.ts';
// Relevé des prix du marché français (eBay.fr) : quota journalier, priorités, coupe-circuit.
// En cas d'échec, rien n'est effacé : les derniers relevés valides restent servis.
import type { Card, Segment } from '../db/schema.ts';
import { SEGMENTS } from '../db/schema.ts';
import { findLanguageAspect, type EbayClient, type LanguageAspect } from '../providers/ebay.ts';
import { buildQuery, parseListings, priceStats, type ParsedListing } from '../providers/ebayParse.ts';
import { HttpError, pool } from '../providers/http.ts';
import type { CardsRepo } from '../repos/cardsRepo.ts';
import type { PricesRepo, SnapshotInput } from '../repos/pricesRepo.ts';
import type { ProvidersRepo } from '../repos/providersRepo.ts';
import type { Config } from '../config.ts';
import { logger } from '../logger.ts';

const log = logger('prix');
export const PROVIDER = 'ebay_fr';
const CALLS_PER_CARD = 1.1; // marge pour les nouvelles tentatives
const MAX_PAGES = 5;

export interface PriceRefreshDeps {
  mailer?: ((to: string, text: string) => Promise<void>) | null;
  ebay: EbayClient | null;
  cards: CardsRepo;
  prices: PricesRepo;
  providers: ProvidersRepo;
  config: Pick<
    Config,
    'EBAY_DAILY_CALL_BUDGET' | 'MAX_CARDS_PER_CYCLE' | 'MARKET_REFRESH_MINUTES' | 'WATCHED_MIN_AGE_MINUTES' | 'BACKFILL_PER_CYCLE' | 'ON_DEMAND_PER_HOUR'
  >;
  now?: () => Date;
}

export type CycleResult =
  | { status: 'skipped'; reason: 'ebay_non_configure' | 'pause' | 'quota' | 'rien_a_faire'; until?: string | null }
  | { status: 'ok' | 'partial' | 'error'; refreshed: number; failed: number; calls: number; error?: string };

/** Nombre de cartes à relever ce cycle pour répartir le quota restant jusqu'à minuit (UTC). */
export function cardsForThisCycle(now: Date, callsUsed: number, budget: number, cycleMinutes: number, maxPerCycle: number) {
  const remaining = budget - callsUsed;
  if (remaining <= 0) return 0;
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const cyclesLeft = Math.max(1, Math.ceil((midnight - now.getTime()) / (cycleMinutes * 6e4)));
  // Reprendre le retard quand plusieurs déclenchements ont été manqués, sans dépasser le plafond du cycle.
  const elapsed = 1 - (midnight - now.getTime()) / 864e5;
  const behind = Math.max(0, budget * elapsed - callsUsed);
  const allocation = Math.min(remaining, Math.max(remaining / cyclesLeft, behind));
  return Math.min(maxPerCycle, Math.floor(allocation / CALLS_PER_CARD));
}

/** Premier passage : cartes jamais relevées, en gardant 25 % du quota du jour pour le suivi régulier. */
export function backfillForThisCycle(unchecked: number, callsUsed: number, budget: number, perCycle: number) {
  const spare = budget * 0.75 - callsUsed;
  return Math.max(0, Math.min(perCycle, unchecked, Math.floor(spare / CALLS_PER_CARD)));
}

export function createPriceRefresh({ mailer, ebay, cards, prices, providers, config, now = () => new Date() }: PriceRefreshDeps) {
  let callsThisCycle = 0;
  let aspectCache: LanguageAspect | null = null;
  const inFlight = new Map<string, Promise<unknown>>();
  const onDemandLog: number[] = [];

  async function languageAspect(): Promise<LanguageAspect | null> {
    if (aspectCache) return aspectCache;
    const raw = await providers.getMeta(PROVIDER, 'language_aspect');
    aspectCache = raw ? (JSON.parse(raw) as LanguageAspect) : null;
    return aspectCache;
  }

  async function refreshCard(card: Card) {
    if (!ebay) throw new Error('eBay non configuré');
    const set = await cards.getSet(card.set_id);
    const query = { name: card.name, localId: card.local_id, setTotal: set?.card_count_official ?? null };
    let lang = await languageAspect();
    let result = await ebay.search(buildQuery(query), lang);
    if (!lang) {
      // Découverte de l'aspect « Langue » d'eBay.fr, mémorisée pour les relevés suivants
      const found = findLanguageAspect(result.aspects);
      if (found) {
        if (!aspectCache) {
          aspectCache = found;
          await providers.setMeta(PROVIDER, 'language_aspect', JSON.stringify(found));
        }
        log.info(`aspect de langue eBay détecté : ${found.name} = ${found.value}`);
        lang = found;
        result = await ebay.search(buildQuery(query), lang);
      }
    }
    // Le chemin de la page suivante reste sous notre contrôle, même en présence d’une URL externe.
    let next = result.nextOffset;
    while (next !== undefined && next < MAX_PAGES * 200) {
      const page = await ebay.search(buildQuery(query), lang, next);
      result.items.push(...page.items);
      next = page.nextOffset;
    }
    if (next !== undefined || result.items.length < result.total || new Set(result.items.map((x) => x.itemId)).size < result.total) {
      await prices.incomplete(card.id, now().toISOString(), result.items.length);
      throw new Error('Recherche eBay incomplète, cote non recalculée');
    }
    const blocked = new Set((await prices.reviews(card.id)).filter((r) => r.verdict !== 'ok').map((r) => r.fingerprint));
    const foundListings = parseListings(result.items, query, Boolean(lang))
      .filter((l) => !blocked.has(fingerprint(card.id, l.itemId, l.title)))
      .filter((l) => !l.endsAt || Date.parse(l.endsAt) > now().getTime());
    const capturedAt = now().toISOString();
    const days = await prices.observationDays(card.id, capturedAt);
    const { listings, deals } = await verifyCandidates(ebay, prices, card.id, foundListings, query, days, now);
    const bySeg = new Map<Segment, ParsedListing[]>();
    for (const l of listings) bySeg.set(l.segment, [...(bySeg.get(l.segment) ?? []), l]);
    const excluded = new Map<string, string>();

    const stats: SnapshotInput[] = [];
    for (const seg of SEGMENTS) {
      const ls = independentOffers(bySeg.get(seg) ?? []);
      if (!ls.length && seg !== 'raw') continue; // l'absence d'annonce non gradée est un relevé utile (offre nulle)
      const statsForSegment = priceStats(ls.map((l) => l.price));
      const retained = new Set(ls.map((l) => l.itemId));
      for (const l of bySeg.get(seg) ?? []) {
        if (!retained.has(l.itemId)) excluded.set(l.itemId, 'Autre offre moins chère du même vendeur');
        else if (l.price < statsForSegment.price_min! || l.price > statsForSegment.price_max!) excluded.set(l.itemId, 'Prix atypique');
      }
      stats.push({
        segment: seg,
        offers_total: seg === 'raw' ? result.total : null,
        ...statsForSegment,
        evidence: evidence(ls, statsForSegment, days.get(seg) ?? 0, (l) => !!comparableKey(l, query.setTotal, Date.parse(capturedAt))),
      });
    }
    const sample = SEGMENTS.flatMap((seg) =>
      listings
        .filter((l) => l.segment === seg)
        .sort((a, b) => a.price - b.price)

        .map((l) => ({
          exclusion: excluded.get(l.itemId) ?? null,
          item_id: l.itemId,
          ends_at: l.endsAt ? new Date(l.endsAt).toISOString() : null,
          segment: seg,
          title: l.title,
          price: l.price,
          currency: l.currency,
          url: l.url,
          condition: l.condition,
          grade: l.grade,
        })),
    );

    const messages = await prices.saveRefresh(
      card.id,
      capturedAt,
      lang ? 'aspect' : 'title',
      stats,
      sample,
      deals,
      (repo) => recordAlerts(repo, card, capturedAt, stats, deals),
      result.items.length,
    );
    if (mailer) await pool(messages, 3, async (m) => mailer(m.to, m.text).catch(() => log.warn('Échec SMTP, notification conservée dans la collection')));
    const status = listings.length ? 'ok' : 'no_listings';
    await cards.markChecked(card.id, status, capturedAt);
    return { listings: listings.length, status };
  }

  async function onError(e: unknown) {
    const err = e as Error;
    const at = now().getTime();
    if (e instanceof HttpError && (e.status === 401 || e.status === 403)) {
      await providers.failure(
        PROVIDER,
        `identifiants eBay refusés (HTTP ${e.status}) : vérifiez EBAY_CLIENT_ID / EBAY_CLIENT_SECRET`,
        new Date(at + 3600e3).toISOString(),
      );
      return 'stop';
    }
    if (e instanceof HttpError && e.status === 429) {
      await providers.failure(PROVIDER, 'quota eBay atteint (HTTP 429)', new Date(at + 1800e3).toISOString());
      return 'stop';
    }
    const n = await providers.failure(PROVIDER, err.message, null);
    if (n >= 5) {
      await providers.pause(PROVIDER, new Date(at + 900e3).toISOString());
      return 'stop';
    }
    return 'continue';
  }

  return {
    refreshCard,

    /** Relève une carte jamais relevée ou ancienne dès qu'on l'ouvre (limité par heure et par quota). Renvoie la promesse ou null. */
    async requestCard(card: Card): Promise<{ done: Promise<unknown> } | null> {
      if (!ebay) return null;
      if (card.price_checked_at && card.price_checked_at > freshSince(now().getTime())) {
        if (card.price_status === 'error' || !(await prices.hasMixedQuote(card.id))) return null;
      }
      const existing = inFlight.get(card.id);
      if (existing) return { done: existing };
      const t = now().getTime();
      while (onDemandLog.length && onDemandLog[0]! < t - 3600e3) onDemandLog.shift();
      if (onDemandLog.length >= config.ON_DEMAND_PER_HOUR) return null;
      const st = await providers.status(PROVIDER);
      if (st?.paused_until && st.paused_until > now().toISOString()) return null;
      const usage = await providers.usageToday(PROVIDER);
      if (usage.calls >= config.EBAY_DAILY_CALL_BUDGET * 0.9) return null;
      // Les lectures asynchrones du quota peuvent laisser passer deux ouvertures simultanées.
      const pending = inFlight.get(card.id);
      if (pending) return { done: pending };
      if (onDemandLog.length >= config.ON_DEMAND_PER_HOUR) return null;
      onDemandLog.push(t);
      const p = refreshCard(card)
        .then(() => providers.success(PROVIDER))
        .catch(async (e) => {
          log.warn(`relevé à la demande ${card.id} en échec`, e);
          await cards.markChecked(card.id, 'error', now().toISOString()).catch(() => {});
          await onError(e);
        })
        .finally(() => inFlight.delete(card.id));
      inFlight.set(card.id, p);
      return { done: p };
    },

    isRefreshing: (id: string) => inFlight.has(id),

    async runCycle(): Promise<CycleResult> {
      if (!ebay) return { status: 'skipped', reason: 'ebay_non_configure' };
      const st = await providers.status(PROVIDER);
      if (st?.paused_until && st.paused_until > now().toISOString()) return { status: 'skipped', reason: 'pause', until: st.paused_until };
      const usage = await providers.usageToday(PROVIDER);
      const spread = cardsForThisCycle(now(), usage.calls, config.EBAY_DAILY_CALL_BUDGET, config.MARKET_REFRESH_MINUTES, config.MAX_CARDS_PER_CYCLE);
      const unchecked = config.BACKFILL_PER_CYCLE ? await cards.countUnchecked() : 0;
      const n = Math.max(spread, backfillForThisCycle(unchecked, usage.calls, config.EBAY_DAILY_CALL_BUDGET, config.BACKFILL_PER_CYCLE));
      if (n === 0) return { status: 'skipped', reason: 'quota' };
      const watchedAge = new Date(now().getTime() - config.WATCHED_MIN_AGE_MINUTES * 6e4).toISOString();
      const todo = await cards.pickForPriceRefresh(n, watchedAge);
      if (!todo.length) return { status: 'skipped', reason: 'rien_a_faire' };
      const jobId = await providers.startJob('market');
      callsThisCycle = 0;
      let stop = false;
      let refreshed = 0;
      let failed = 0;
      let lastError: string | undefined;
      await pool(todo, 3, async (card) => {
        if (stop) return;
        try {
          await refreshCard(card);
          refreshed++;
          await providers.success(PROVIDER);
        } catch (e) {
          failed++;
          lastError = (e as Error).message;
          log.warn(`relevé ${card.id} en échec`, e);
          await cards.markChecked(card.id, 'error', now().toISOString()).catch(() => {});
          if ((await onError(e)) === 'stop') stop = true;
        }
      });
      const status = failed === 0 ? 'ok' : refreshed ? 'partial' : 'error';
      await providers.finishJob(jobId, status, { refreshed, failed, calls: callsThisCycle, error: lastError });
      return { status, refreshed, failed, calls: callsThisCycle, error: lastError };
    },

    /** À brancher sur EbayClient.onCall : chaque requête envoyée est comptée dans le quota du jour. */
    countCall() {
      callsThisCycle++;
      return providers.countCall(PROVIDER, false, config.EBAY_DAILY_CALL_BUDGET);
    },
  };
}
export type PriceRefresh = ReturnType<typeof createPriceRefresh>;
