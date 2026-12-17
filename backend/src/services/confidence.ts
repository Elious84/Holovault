import { z } from 'zod';
import type { ParsedListing, PriceStats } from '../providers/ebayParse.ts';

const input = z.object({
  volume: z.number().int().positive(),
  identified: z.number().int().nonnegative(),
  sellers: z.number().int().nonnegative(),
  spread: z.number().nonnegative(),
  days: z.number().int().nonnegative(),
});
export function evidence(items: ParsedListing[], stats: PriceStats, days: number, identified: (offer: ParsedListing) => boolean) {
  if (!stats.price_median || stats.price_min === null || stats.price_max === null || stats.price_p25 === null || stats.price_p75 === null) return null;
  const kept = items.filter((x) => x.price >= stats.price_min! && x.price <= stats.price_max!);
  return JSON.stringify({
    volume: stats.offers,
    identified: kept.filter(identified).length,
    sellers: new Set(kept.map((x) => x.sellerKey).filter(Boolean)).size,
    spread: (stats.price_p75 - stats.price_p25) / stats.price_median,
    days,
  });
}
export function confidence(raw: string | null, at: string, now = Date.now()) {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const data = input.safeParse(parsed);
  const age = now - Date.parse(at);
  if (!data.success || !Number.isFinite(age) || age < 0) return null;
  const { volume, identified, sellers, spread, days } = data.data;
  const part = (label: string, weight: number, ratio: number) => ({ label, weight, points: Math.round(weight * Math.min(1, Math.max(0, ratio))) });
  const factors = [
    part(volume + ' offres retenues', 25, volume / 20),
    part(identified + ' sur ' + volume + ' avec numéro et état précis', 25, identified / volume),
    part(sellers + ' vendeurs distincts identifiés', 15, sellers / 10),
    part('Écart interquartile de ' + Math.round(spread * 100) + ' % de la médiane', 15, volume < 2 ? 0 : 1 - spread),
    part('Fraîcheur du relevé sur 6 h', 10, 1 - age / 21600000),
    part(days + ' jours cotés sur les 30 jours précédents', 10, days / 30),
  ];
  return { score: factors.reduce((s, x) => s + x.points, 0), factors };
}
export function explainDeals<T extends { evidence: string | null; captured_at: string }>(rows: T[]) {
  return rows.map(({ evidence, ...row }) => ({ ...row, confidence: confidence(evidence, row.captured_at) }));
}
