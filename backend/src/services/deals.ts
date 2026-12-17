import { evidence } from './confidence.ts';
import type { Deal, Segment } from '../db/schema.ts';
import { normalize, priceStats, type ParsedListing } from '../providers/ebayParse.ts';

export const DEFAULT_DISCOUNT = 15;
export const freshSince = (now: number) => new Date(now - 6 * 3600000).toISOString();

export function comparableKey(l: ParsedListing, total: number | null, now: number) {
  const title = normalize(l.title);
  const numbers = [...title.matchAll(/\b[a-z]{0,3}\d+\s*\/\s*(\d+)\b/g)];
  if (!total || numbers.length !== 1 || Number(numbers[0]?.[1]) !== total) return;
  if (l.feedback !== undefined && !(l.feedback > 0)) return;
  if (l.endsAt && !(Date.parse(l.endsAt) > now)) return;
  if (!/^https:\/\/(?:www\.)?ebay\.(?:fr|com)\/itm\//i.test(l.url)) return;
  if (
    /\?|\b(potentiel|potentielle|possible|probable|peut etre|estime|style|type|sans|non|pas|abimee?|rayee?|pliee?|played|poor|damaged|mp|hp|lp|good|excellent|reverse|edition|reprint|copie|ou|x\d+|en us|us|deu|ita|esp|cn|kr)\b/.test(
      title,
    )
  )
    return;
  const finish = /\bnon holo\b/.test(title) ? 'normal' : /\b(holo|holographique|holographic)\b/.test(title) ? 'holo' : 'inconnu';
  if (l.grade) {
    if ((title.match(/\b(?:psa|pca|cgc|bgs|beckett|sgc|ace|ccc|collect aura|tag|ags|gma|mnt|ksa)\s*\d*/g)?.length ?? 0) !== 1) return;
    return l.grade + '|' + finish;
  }
  if (l.segment === 'raw_nm' && !/\b(gradee?|gradation|psa|pca|bgs|cgc)\b/.test(title))
    return (/\bmint\b/.test(title) && !/\bnear mint\b/.test(title) ? 'mint' : 'raw_nm') + '|' + finish;
  if (l.segment === 'raw' && /\btres bon etat\b/.test(title)) return 'tbe|' + finish;
}

// Une offre par vendeur connu : le prix le plus bas accessible à l’acheteur.
// Deux identités absentes ne permettent pas de conclure à un vendeur commun.
export function independentOffers(listings: ParsedListing[]) {
  const bySeller = new Map<string, ParsedListing>();
  for (const l of listings) {
    const key = l.sellerKey ? 'seller:' + l.sellerKey : 'item:' + l.itemId;
    const prev = bySeller.get(key);
    if (!prev || l.price < prev.price) bySeller.set(key, l);
  }
  return [...bySeller.values()];
}

export function detectDeals(listings: ParsedListing[], total: number | null, now = Date.now(), days = new Map<Segment, number>()) {
  const groups = new Map<string, ParsedListing[]>();
  for (const l of listings) {
    const key = comparableKey(l, total, now);
    if (key) groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const results: Omit<Deal, 'card_id' | 'captured_at'>[] = [];
  for (const offersByState of groups.values()) {
    const group = independentOffers(offersByState);
    if (group.length < 6) continue;
    for (const l of group) {
      const peers = group.filter((x) => x.itemId !== l.itemId);
      const stats = priceStats(peers.map((x) => x.price));
      const { price_median: median, offers } = stats;
      if (!median || offers < 5 || l.price >= median) continue;
      results.push({
        evidence: evidence(peers, stats, days.get(l.segment) ?? 0, () => true),
        verified_at:null,item_id: l.itemId,
        segment: l.segment,
        title: l.title,
        url: l.url,
        price: l.price,
        shipping: l.shipping ?? null,
        delivery_zip: l.deliveryZip ?? null,
        median,
        offers,
        discount: ((median - l.price) * 100) / median,
        ends_at: l.endsAt ? new Date(l.endsAt).toISOString() : null,
      });
    }
  }
  return results;
}
