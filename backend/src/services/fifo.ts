import { z } from 'zod';
import { SEGMENTS } from '../db/schema.ts';
import { ApiError } from '../http/errors.ts';
const cents = z.number().int().min(0).max(100000000);
export const trade = z.object({
  card_id: z.string().max(80),
  segment: z.enum(SEGMENTS),
  day: z.iso.date().refine((d) => d <= new Date().toISOString().slice(0, 10)),
  kind: z.enum(['buy', 'sell']),
  quantity: z.number().int().min(1).max(10000),
  unit: cents,
  fees: cents,
});
export type Trade = z.infer<typeof trade>;
// Les opérations sont ordonnées par date puis par identifiant d’écriture.
export function fifo<T extends Trade>(rows: T[]) {
  const stock = new Map<string, { left: number; cost: number }[]>();
  let profit = 0,
    invested = 0;
  const items = rows.map((row) => {
    const key = JSON.stringify([row.card_id, row.segment]);
    const queue = stock.get(key) ?? [];
    stock.set(key, queue);
    const amount = row.unit * row.quantity;
    if (row.kind === 'buy') {
      queue.push({ left: row.quantity, cost: amount + row.fees });
      invested += amount + row.fees;
      return { ...row, gain: null };
    }
    let left = row.quantity,
      cost = 0;
    while (left) {
      const batch = queue[0];
      if (!batch) throw new ApiError(409, 'Stock insuffisant à la date de vente pour cet état.', 'stock');
      const n = Math.min(left, batch.left);
      const share = n === batch.left ? batch.cost : Math.round((batch.cost / batch.left) * n);
      batch.left -= n;
      batch.cost -= share;
      cost += share;
      left -= n;
      if (!batch.left) queue.shift();
    }
    invested -= cost;
    const gain = amount - row.fees - cost;
    profit += gain;
    return { ...row, gain };
  });
  return { profit, invested, items: items.reverse() };
}
