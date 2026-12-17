import type { Segment } from '../db/schema.ts';

/** Contrat réservé aux relevés de cartes FR vendues depuis la France en euros natifs. */
export interface SourceQuote {
  segment: Segment;
  median: number | null;
  offers: number;
  capturedAt: string;
}
export interface PriceSource {
  id: string;
  label: string;
  read(cardId: string): Promise<SourceQuote[]>;
}
