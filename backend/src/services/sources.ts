import type { PriceSource } from '../providers/priceSource.ts';
import type { PriceLatest } from '../db/schema.ts';

export const ebaySource = (latest: PriceLatest[]): PriceSource => ({
  id: 'ebay_fr',
  label: 'eBay.fr',
  read: async (id) =>
    latest
      .filter((p) => p.card_id === id && p.source === 'ebay_fr')
      .map((p) => ({ segment: p.segment, median: p.price_median, offers: p.offers, capturedAt: p.captured_at })),
});

export function compareSources(cardId: string, sources: PriceSource[]) {
  return Promise.all(
    sources.map(async ({ id, label, read }) => {
      try {
        const quotes = (await read(cardId)).filter(
          (p) => p.offers > 0 && p.median !== null && p.median > 0 && Number.isFinite(p.median) && Number.isFinite(Date.parse(p.capturedAt)),
        );
        return { id, label, quotes, unavailable: false };
      } catch {
        return { id, label, quotes: [], unavailable: true };
      }
    }),
  );
}
