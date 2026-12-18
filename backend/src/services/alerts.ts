import { matches } from './radar.ts';
import type { alertsRepo } from '../repos/alertsRepo.ts';
import type { Card, Deal, Segment } from '../db/schema.ts';
import type { SnapshotInput } from '../repos/pricesRepo.ts';
import { DEFAULT_DISCOUNT } from './deals.ts';

export function crossing(limit: number | null, median: number | null, active: boolean) {
  if (limit === null) return false;
  return median === null ? active : median <= limit;
}
const states: Record<Segment, string> = {
  raw: 'non gradée',
  raw_nm: 'quasi neuve',
  graded_9: 'gradée 9 ou 9,5',
  graded_10: 'gradée 10',
  graded_other: 'autre grade',
};
export async function recordAlerts(
  repo: ReturnType<typeof alertsRepo>,
  card: Card,
  at: string,
  stats: SnapshotInput[],
  deals: Omit<Deal, 'card_id' | 'captured_at'>[],
) {
  const mail: { to: string; text: string }[] = [];
  for (const w of await repo.watchers(card.id)) {
    const median = stats.find((s) => s.segment === w.segment)?.price_median ?? null;
    const active = crossing(w.alert_below, median, !!w.below_active);
    const add = async (key: string, price: number, threshold: number | null, url: string | null) => {
      const inserted = await repo.add({ user_id: w.user_id, card_id: card.id, event_key: key, segment: w.segment, created_at: at, price, threshold, url });
      if (inserted && w.email === w.opted)
        mail.push({
          to: w.email,
          text: [
            card.name + ' · ' + states[w.segment],
            url ? 'Nouvelle bonne affaire' : 'Seuil atteint (' + threshold + ' €)',
            price.toFixed(2) + ' € · prix demandé eBay.fr hors port',
            at,
            url,
            'Gère tes alertes dans ta collection HoloVault.',
          ]
            .filter(Boolean)
            .join('\n'),
        });
    };
    if (active !== !!w.below_active) {
      await repo.active(w.user_id, card.id, active);
      if (active && median !== null) await add('threshold:' + at, median, w.alert_below, null);
    }
    for (const d of deals)
      if (
        d.verified_at &&
        Date.now() - Date.parse(d.verified_at) < 60000 &&
        (!d.ends_at || Date.parse(d.ends_at) > Date.now()) &&
        d.segment === w.segment &&
        d.discount >= DEFAULT_DISCOUNT
      )
        await add('deal:' + d.item_id, d.price, null, d.url);
  }
  if (deals.some((d) => d.verified_at)) {
    const { rules, first } = await repo.radar(card.id);
    for (const d of deals) {
      if (!d.verified_at || Date.now() - Date.parse(d.verified_at) >= 60000 || (d.ends_at && Date.parse(d.ends_at) <= Date.now())) continue;
      for (const r of rules) {
        if (!matches(r, card, d, first.get(d.item_id) ?? at)) continue;
        const added = await repo.add({
          user_id: r.user_id,
          card_id: card.id,
          event_key: 'deal:' + d.item_id,
          segment: d.segment,
          created_at: at,
          price: d.price,
          threshold: null,
          url: d.url,
        });
        if (added && r.email === r.opted)
          mail.push({
            to: r.email,
            text: [card.name, states[d.segment], 'Radar · prix demandé eBay.fr hors port', d.price.toFixed(2) + ' €', at, d.url].join('\n'),
          });
      }
    }
  }
  return mail;
}
