import type { Database } from '../db/schema.ts';
import type { CardRow } from './marketView.ts';
import { opportunities } from './opportunities.ts';
import { median } from './extensions.ts';
type Observation = Database['outcomes'];
export function selection(cards: CardRow[], now = Date.now()) {
  const groups = opportunities(
    cards.filter((c) => c.price && c.price.langMethod !== 'demo' && c.price.segment === 'raw' && Date.parse(c.price.capturedAt) <= now),
    {},
  );
  const day = new Date(now).toISOString().slice(0, 10);
  const at = (days: number) => new Date(now + days * 86400000).toISOString();
  return Object.entries(groups).flatMap(([cohort, items]) =>
    items.flatMap(({ card }) =>
      [30, 60, 90].map((horizon) => ({
        day,
        cohort,
        card_id: card.id,
        horizon,
        baseline: card.price.median,
        observed: card.price.capturedAt,
        due: at(horizon),
        deadline: at(horizon + 1),
        closing: null,
        closed: null,
      })),
    ),
  );
}
export function outcomes(rows: Observation[], at = new Date().toISOString()) {
  const groups = new Map<string, Observation[]>();
  for (const row of rows) {
    const key = row.cohort + row.horizon;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return [...groups.values()]
    .map((group) => {
      const { cohort, horizon } = group[0]!;
      const returns = group.flatMap((r) => (r.closing !== null && r.closed && r.closed <= at ? [r.closing / r.baseline - 1] : []));
      const missed = group.filter((r) => r.deadline <= at && r.closing === null).length;
      return {
        cohort,
        horizon,
        measured: returns.length,
        missed,
        pending: group.length - returns.length - missed,
        median: median(returns),
        rising: returns.filter((x) => x > 0).length,
      };
    })
    .sort((a, b) => a.horizon - b.horizon || a.cohort.localeCompare(b.cohort));
}
