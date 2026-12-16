// TCGdex — catalogue officiel des cartes en français (noms, extensions, numéros, raretés, visuels).
// Les prix renvoyés par TCGdex (Cardmarket toutes langues, TCGplayer US) ne sont PAS utilisés : ils ne
// représentent pas le marché français.
import { requestJson } from './http.ts';

export interface TcgdexBrief {
  id: string;
  localId: string;
  name: string;
  image?: string;
}

export interface TcgdexCard {
  id: string;
  localId: string;
  name: string;
  category?: string;
  rarity?: string;
  illustrator?: string;
  image?: string;
  hp?: number;
  types?: string[];
  set: { id: string; name: string };
}

export interface TcgdexSet {
  id: string;
  name: string;
  releaseDate?: string;
  logo?: string;
  symbol?: string;
  serie?: { id: string; name: string };
  cardCount?: { official?: number; total?: number };
}

export class TcgdexClient {
  constructor(private readonly base: string) {}

  listByRarity(rarity: string) {
    return requestJson<TcgdexBrief[]>(`${this.base}/cards?rarity=eq:${encodeURIComponent(rarity)}`, { timeoutMs: 30_000 });
  }

  searchByName(q: string, limit = 40) {
    return requestJson<TcgdexBrief[]>(
      `${this.base}/cards?name=${encodeURIComponent(q)}&pagination:itemsPerPage=${limit}`,
    );
  }

  getCard(id: string) {
    return requestJson<TcgdexCard>(`${this.base}/cards/${encodeURIComponent(id)}`);
  }

  getSet(id: string) {
    return requestJson<TcgdexSet>(`${this.base}/sets/${encodeURIComponent(id)}`);
  }
}
