import {rarityName} from './rarity.ts'
import { z } from 'zod';
import { SEGMENTS, type Deal, type Card } from '../db/schema.ts';
import { DEFAULT_DISCOUNT } from './deals.ts';
export const search = z
  .object({
    set: z.string().min(1).max(100).optional(),
    rarity: z.string().min(1).max(100).optional(),
    segment: z.enum(SEGMENTS).optional(),
    max: z.coerce.number().positive().optional(),
    discount: z.coerce.number().min(DEFAULT_DISCOUNT).max(100).default(DEFAULT_DISCOUNT),
  })
  .strict();
export function matches(
  rule: { created_at: string; filters: string },
  card: Pick<Card, 'set_id' | 'rarity'>,
  d: Pick<Deal, 'price' | 'discount' | 'segment'>,
  first: string,
) {
  const f = search.parse(JSON.parse(rule.filters));
  return (
    rule.created_at <= first &&
    (!f.set || card.set_id === f.set) &&
    (!f.rarity || rarityName(card.rarity)===rarityName(f.rarity)) &&
    (!f.segment || d.segment === f.segment) &&
    d.price <= (f.max ?? Infinity) &&
    d.discount >= f.discount
  );
}
