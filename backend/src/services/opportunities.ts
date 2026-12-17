import type { CardRow } from './marketView.ts';

type Priced = CardRow & { price: NonNullable<CardRow['price']> & { median: number } };
interface Filters {
  set?: string;
  rarity?: string;
  signal?: string;
  max?: number;
  offers?: number;
}

export function opportunities(rows: CardRow[], q: Filters) {
  const since = new Date(Date.now() - 14 * 86400000).toISOString();
  const fresh = rows.filter((c): c is Priced => !!c.price?.median && c.price.offers > 0 && c.price.capturedAt >= since && c.score.score !== null);
  const groups = new Map<string, Priced[]>();
  for (const c of fresh) {
    if (!c.rarity) continue;
    const key = JSON.stringify([c.set.id, c.rarity]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(c);
  }
  const discounts = new Map<string, number>();
  for (const peers of groups.values()) {
    if (peers.length < 6) continue;
    peers.sort((a, b) => a.price.median - b.price.median);
    const middle = (peers.length - 2) / 2;
    peers.forEach((card, i) => {
      const other = (j: number) => peers[j >= i ? j + 1 : j]!.price.median;
      const ref = (other(Math.floor(middle)) + other(Math.ceil(middle))) / 2;
      discounts.set(card.id, ((ref - card.price.median) * 100) / ref);
    });
  }
  const selected = fresh
    .filter(
      (c) =>
        (!q.set || c.set.id === q.set) &&
        (!q.rarity || c.rarity === q.rarity) &&
        (!q.signal || c.score.signal === q.signal) &&
        c.price.median <= (q.max ?? Infinity) &&
        c.price.offers >= (q.offers ?? 0),
    )
    .map((card) => ({ card, discount: discounts.get(card.id) ?? null }));
  const regular = selected.filter((x) => x.card.score.signal !== 'hot');
  return {
    top: [...regular].sort((a, b) => b.card.score.score! - a.card.score.score!).slice(0, 12),
    momentum: regular
      .filter(({ card: { price: p } }) => p.offers >= 10 && (p.change7d ?? 0) > 0 && (p.change30d ?? 0) > 0)
      .sort((a, b) => b.card.price.change7d! - a.card.price.change7d!)
      .slice(0, 12),
    value: regular
      .filter((x) => (x.discount ?? 0) >= 20)
      .sort((a, b) => b.discount! - a.discount!)
      .slice(0, 12),
    hot: selected
      .filter((x) => x.card.score.signal === 'hot')
      .sort((a, b) => (b.card.price.change7d ?? 0) - (a.card.price.change7d ?? 0))
      .slice(0, 12),
  };
}
