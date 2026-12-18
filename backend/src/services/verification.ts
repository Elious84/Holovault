import { matches } from './radar.ts';
import type { Segment } from '../db/schema.ts';
import type { EbayClient, ItemDetail } from '../providers/ebay.ts';
import { parseListings, normalize, languageOf, type CardQuery, type ParsedListing } from '../providers/ebayParse.ts';
import { HttpError, pool } from '../providers/http.ts';
import type { PricesRepo } from '../repos/pricesRepo.ts';
import { DEFAULT_DISCOUNT, detectDeals, comparableKey } from './deals.ts';

export function confirmed(item: Pick<ItemDetail, 'estimatedAvailabilities' | 'itemEndDate'>, now: number) {
  if (item.itemEndDate !== undefined && !(Date.parse(item.itemEndDate) > now)) return false;
  const availability = item.estimatedAvailabilities ?? [];
  return (
    availability.length > 0 &&
    availability.every((a) => a.estimatedAvailabilityStatus === 'IN_STOCK' && (a.estimatedAvailableQuantity === undefined || a.estimatedAvailableQuantity > 0))
  );
}

function match(detail: ItemDetail, original: ParsedListing, query: CardQuery, at: number) {
  if (detail.itemId !== original.itemId || detail.itemLocation?.country !== 'FR' || !detail.buyingOptions?.includes('FIXED_PRICE') || !confirmed(detail, at)) return;
  const langs = detail.localizedAspects?.filter((a) => /^(langue|language)\b/.test(normalize(a.name))) ?? [];
  if (langs.some((a) => languageOf(a.value) !== 'fr')) return;
  const [offer] = parseListings([detail], query, langs.length > 0);
  if (!offer || offer.price !== original.price || offer.title !== original.title || offer.segment !== original.segment) return;
  if (original.sellerKey && original.sellerKey !== offer.sellerKey) return;
  if (!comparableKey(offer, query.setTotal ?? null, at)) return;
  return { ...offer, endsAt: offer.endsAt ?? original.endsAt, url: detail.itemWebUrl ? offer.url : original.url };
}

export async function verifyCandidates(
  ebay: EbayClient,
  prices: PricesRepo,
  cardId: string,
  found: ParsedListing[],
  query: CardQuery,
  days: Map<Segment, number>,
  now: () => Date,
) {
  const detect = (items: ParsedListing[]) => detectDeals(items, query.setTotal ?? null, now().getTime(), days);
  const deals = detect(found);
  const eligible = deals.filter((d) => d.discount >= DEFAULT_DISCOUNT);
  if (!eligible.length) return { listings: found, deals };
  const { watchers, sent, radar, card } = await prices.alertAudience(cardId);
  const notified = new Set(sent.map((n) => n.user_id + ':' + n.event_key));
  const targets = eligible.filter(
    (d) =>
      radar.rules.some((r) => matches(r, card, d, radar.first.get(d.item_id) ?? now().toISOString()) && !notified.has(r.user_id + ':deal:' + d.item_id)) ||
      watchers.some((w) => w.segment === d.segment && !notified.has(w.user_id + ':deal:' + d.item_id)),
  );
  if (!targets.length) return { listings: found, deals };
  const originals = new Map(found.map((l) => [l.itemId, l]));
  const checked = new Map<string, string>();
  const blocked = new Set<string>();
  let stopped = false;
  const results = await pool(targets, 3, async (d) => {
    if (stopped) return;
    try {
      const detail = await ebay.item(d.item_id);
      const at = now();
      const current = match(detail, originals.get(d.item_id)!, query, at.getTime());
      if (!current) {
        originals.delete(d.item_id);
        return;
      }
      originals.set(d.item_id, current);
      checked.set(d.item_id, at.toISOString());
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) originals.delete(d.item_id);
      else if (e instanceof HttpError && e.status >= 500) blocked.add(d.item_id);
      else {
        stopped = true;
        throw e;
      }
    }
  });
  for (const r of results) if (r.status === 'rejected') throw r.reason;
  // Une offre écartée pouvait servir de référence à une autre. Recalculer avant l’écriture.
  const at = now().getTime();
  const listings = [...originals.values()].filter((l) => !l.endsAt || Date.parse(l.endsAt) > at);
  const updated = detect(listings).filter((d) => !blocked.has(d.item_id));
  for (const d of updated) {
    const stamp = checked.get(d.item_id);
    if (stamp && at - Date.parse(stamp) < 60000) d.verified_at = stamp;
  }
  return { listings, deals: updated };
}
