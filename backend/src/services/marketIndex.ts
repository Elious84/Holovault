// Indice du marché français suivi : indice chaîné (base 100) calculé sur les médianes non gradées.
// Chaque jour, la variation est mesurée sur les cartes cotées les deux jours (même panier) : l'ajout
// de nouvelles cartes au suivi ne fausse donc pas l'évolution. Une cote reste valable 7 jours au plus.
import type { MarketIndexTable } from '../db/schema.ts';

const DAY = 864e5;
export const CARRY_DAYS = 7;

const dayStr = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function computeMarketIndex(rows: { card_id: string; day: string; median: number }[], computedAt = new Date().toISOString()): MarketIndexTable[] {
  if (!rows.length) return [];
  const byCard = new Map<string, Map<string, number>>();
  let first = Infinity;
  let last = -Infinity;
  for (const r of rows) {
    if (!(r.median > 0)) continue;
    const m = byCard.get(r.card_id) ?? new Map<string, number>();
    m.set(r.day, r.median);
    byCard.set(r.card_id, m);
    const t = Date.parse(r.day);
    first = Math.min(first, t);
    last = Math.max(last, t);
  }
  const lastSeen = new Map<string, { v: number; t: number }>();
  const out: MarketIndexTable[] = [];
  let index = 100;
  let prevPrices: Map<string, number> | null = null;
  for (let t = first; t <= last; t += DAY) {
    const day = dayStr(t);
    const prices = new Map<string, number>();
    for (const [card, m] of byCard) {
      const v = m.get(day);
      if (v !== undefined) lastSeen.set(card, { v, t });
      const seen = lastSeen.get(card);
      if (seen && t - seen.t <= CARRY_DAYS * DAY) prices.set(card, seen.v);
    }
    if (!prices.size) continue;
    if (prevPrices) {
      let now = 0;
      let before = 0;
      for (const [card, v] of prices) {
        const p = prevPrices.get(card);
        if (p !== undefined) {
          now += v;
          before += p;
        }
      }
      if (before > 0) index *= now / before;
    }
    const total = [...prices.values()].reduce((a, b) => a + b, 0);
    out.push({ day, index_value: Math.round(index * 1000) / 1000, total_value: Math.round(total * 100) / 100, avg_price: Math.round((total / prices.size) * 100) / 100, cards: prices.size, computed_at: computedAt });
    prevPrices = prices;
  }
  return out;
}

/** Variation de l'indice sur `days` jours, ou null si l'historique ne couvre pas la période. */
export function indexChange(series: { day: string; index_value: number }[], days: number): number | null {
  const lastP = series[series.length - 1];
  if (!lastP) return null;
  const target = Date.parse(lastP.day) - days * DAY;
  let ref: { day: string; index_value: number } | undefined;
  for (const p of series) if (Date.parse(p.day) <= target) ref = p;
  if (!ref || target - Date.parse(ref.day) > Math.max(2, days * 0.25) * DAY) return null;
  return lastP.index_value / ref.index_value - 1;
}
