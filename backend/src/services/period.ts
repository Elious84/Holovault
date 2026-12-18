import type { CardRow } from './marketView.ts';
import type { HistoryPoint } from '../repos/pricesRepo.ts';
import type { PricesRepo } from '../repos/pricesRepo.ts';
export async function periodChange(repo: PricesRepo, id: string, price: CardRow['price'], period: string, points: HistoryPoint[]) {
  if (!price?.median) return null;
  switch (period) {
    case '24h':
      return price.change24h;
    case '7d':
      return price.change7d;
    case '30d':
      return price.change30d;
    case '1y':
      return price.change1y;
    case '90d': {
      const base = await repo.referenceMedian(id, price.segment, Date.parse(price.capturedAt), 90);
      return base ? price.median / base - 1 : null;
    }
  }
  const first = points.find((p) => p.median !== null && p.median > 0);
  if (!first?.median || first.t >= price.capturedAt) return null;

  return price.median / first.median - 1;
}
