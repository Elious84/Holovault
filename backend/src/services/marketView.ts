// Vue « marché » en mémoire : chaque carte avec son extension, sa dernière cote FR (non gradée) et son score.
// Reconstruite après chaque cycle de relevé ou synchronisation du catalogue ; les listes et le tableau
// de bord filtrent cette vue au lieu de relancer des jointures à chaque requête.
import type { Card, CardSet, PriceLatest, Segment } from '../db/schema.ts';
import type { CardsRepo } from '../repos/cardsRepo.ts';
import type { PricesRepo } from '../repos/pricesRepo.ts';
import { rarityName } from './rarity.ts';
import { confidence } from './confidence.ts';
import { scoreCard, type ScoreResult } from './scoring.ts';

export interface CardRow {
  id: string;
  name: string;
  lang: string;
  localId: string;
  number: string; // ex. « 199/165 »
  rarity: string | null;
  category: string | null;
  illustrator: string | null;
  types: string[];
  image: string | null; // URL de base TCGdex du visuel FR
  inUniverse: boolean;
  set: { id: string; name: string; serie: string | null; releaseDate: string | null; symbol: string | null; logo: string | null; total: number | null };
  price: {
    segment: Segment;
    confidence: ReturnType<typeof confidence>;
    median: number | null;
    min: number | null;
    max: number | null;
    mean: number | null;
    p25: number | null;
    p75: number | null;
    offers: number;
    offersTotal: number | null;
    capturedAt: string;
    change24h: number | null;
    change7d: number | null;
    change30d: number | null;
    change1y: number | null;
    langMethod: string;
  } | null;
  priceCheckedAt: string | null;
  priceStatus: string | null;
  score: ScoreResult;
}

export function toPrice(p: PriceLatest | undefined): CardRow['price'] {
  if (!p || !p.offers || !(Date.parse(p.captured_at) <= Date.now())) return null;
  return {
    segment: p.segment,
    confidence: confidence(p.evidence, p.captured_at),
    median: p.price_median,
    min: p.price_min,
    max: p.price_max,
    mean: p.price_mean,
    p25: p.price_p25,
    p75: p.price_p75,
    offers: p.offers,
    offersTotal: p.offers_total,
    capturedAt: p.captured_at,
    change24h: p.change_24h,
    change7d: p.change_7d,
    change30d: p.change_30d,
    change1y: p.change_1y,
    langMethod: p.lang_method,
  };
}

export function buildRow(c: Card, s: CardSet | undefined, p: PriceLatest | undefined): CardRow {
  const price = toPrice(p);
  const total = s?.card_count_official ?? null;
  return {
    id: c.id,
    name: c.name,
    lang: c.lang,
    localId: c.local_id,
    number: total ? `${c.local_id}/${total}` : c.local_id,
    rarity: rarityName(c.rarity),
    category: c.category,
    illustrator: c.illustrator,
    types: JSON.parse(c.types_json) as string[],
    image: c.image_base,
    inUniverse: c.in_universe === 1,
    set: {
      id: c.set_id,
      name: s?.name ?? c.set_id,
      serie: s?.serie_name ?? null,
      releaseDate: s?.release_date ?? null,
      symbol: s?.symbol_url ?? null,
      logo: s?.logo_url ?? null,
      total,
    },
    price,
    priceCheckedAt: c.price_checked_at && Date.parse(c.price_checked_at) <= Date.now() ? c.price_checked_at : null,
    priceStatus: c.price_status,
    score: rating(c, s?.release_date ?? null, price),
  };
}
function rating(c: Pick<CardRow, 'name' | 'category' | 'rarity'>, releaseDate: string | null, price: CardRow['price']) {
  return scoreCard({
    name: c.name,
    category: c.category,
    rarity: rarityName(c.rarity),
    releaseDate,
    capturedAt: price?.capturedAt,
    confidence: price?.confidence?.score,
    median: price?.median ?? null,
    offers: price?.offers ?? 0,
    p25: price?.p25 ?? null,
    p75: price?.p75 ?? null,
    change7d: price?.change7d ?? null,
    change30d: price?.change30d ?? null,
  });
}
export function withPrice(c: CardRow, price: CardRow['price']): CardRow {
  return { ...c, price, score: rating(c, c.set.releaseDate, price) };
}

/** checkEveryMs : la base peut être modifiée par un autre processus (relevé GitHub Actions) ; on vérifie son empreinte. */
export function createMarketView(cards: CardsRepo, prices: PricesRepo, checkEveryMs = 0) {
  let rows: CardRow[] | null = null;
  let building: Promise<CardRow[]> | null = null;
  let version = '';
  let checkedAt = 0;
  let validUntil = 0;

  async function build() {
    const [all, sets, latest] = await Promise.all([cards.all(), cards.allSets(), prices.allLatest('raw')]);
    const setMap = new Map(sets.map((s) => [s.id, s]));
    const priceMap = new Map(latest.map((p) => [p.card_id, p]));
    return all.map((c) => buildRow(c, setMap.get(c.set_id), priceMap.get(c.id)));
  }

  return {
    async rows(): Promise<CardRow[]> {
      if (rows && Date.now() >= validUntil) rows = null;
      if (rows && Date.now() - checkedAt >= checkEveryMs) {
        checkedAt = Date.now();
        const v = await cards.dataVersion();
        if (v !== version) rows = null;
      }
      if (rows) return rows;
      building ??= cards
        .dataVersion()
        .then(async (v) => {
          const r = await build();
          version = v;
          checkedAt = Date.now();
          return r;
        })
        .then((r) => {
          validUntil = r.reduce(
            (expiry, c) => (c.score.signal === 'strong' && c.price ? Math.min(expiry, Date.parse(c.price.capturedAt) + 86400000) : expiry),
            checkedAt + 60000,
          );
          rows = r;
          building = null;
          return r;
        });
      return building;
    },
    invalidate() {
      rows = null;
    },
  };
}
export type MarketView = ReturnType<typeof createMarketView>;
