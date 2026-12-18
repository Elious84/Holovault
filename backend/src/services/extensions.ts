import type { CardRow } from './marketView.ts';
export function median(values: number[]) {
  if (!values.length) return null;
  const a = [...values].sort((x, y) => x - y);
  return (a[Math.floor((a.length - 1) / 2)]! + a[Math.floor(a.length / 2)]!) / 2;
}
export function extensions(rows: Pick<CardRow, 'set' | 'price'>[], now = Date.now()) {
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!groups.has(row.set.id)) groups.set(row.set.id, []);
    groups.get(row.set.id)!.push(row);
  }
  return [...groups]
    .map(([id, group]) => {
      const prices = group.flatMap((r) => {
        const p = r.price,
          age = p ? now - Date.parse(p.capturedAt) : Infinity;
        return p && p.median && p.offers > 0 && age >= 0 && age <= 14 * 86400000 ? [p] : [];
      });
      const movement = (field: 'change7d' | 'change30d') => {
        const changes = prices.flatMap((p) => (p[field] === null ? [] : [p[field]]));
        return { change: median(changes), count: changes.length };
      };
      return {
        id,
        name: group[0]!.set.name,
        total: group.length,
        priced: prices.length,
        median: median(prices.map((p) => p.median!)),
        offers: prices.reduce((s, p) => s + p.offers, 0),
        week: movement('change7d'),
        month: movement('change30d'),
      };
    })
    .sort((a, b) => b.priced - a.priced);
}
