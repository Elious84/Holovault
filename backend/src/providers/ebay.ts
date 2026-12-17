// eBay France — API officielle Browse (annonces actives d'eBay.fr, articles situés en France, prix en €).
// Les ventes conclues (Marketplace Insights API) sont réservées aux partenaires agréés par eBay :
// HoloVault s'appuie donc sur les prix demandés des annonces à prix fixe.
import { HttpError, requestJson } from './http.ts';
import type { EbayItemSummary } from './ebayParse.ts';

export const EBAY_MARKETPLACE = 'EBAY_FR';

export interface LanguageAspect {
  name: string; // ex. « Langue »
  value: string; // ex. « Français »
}

export interface ItemDetail extends EbayItemSummary {
  estimatedAvailabilities?: { estimatedAvailabilityStatus?: string; estimatedAvailableQuantity?: number }[];
  localizedAspects?: { name: string; value: string }[];
}
export interface EbaySearchResult {
  nextOffset?: number;
  total: number;
  items: EbayItemSummary[];
  aspects: { name: string; values: { value: string; count: number }[] }[];
}

interface SearchResponse {
  next?: string;
  total?: number;
  itemSummaries?: EbayItemSummary[];
  refinement?: {
    aspectDistributions?: {
      localizedAspectName: string;
      aspectValueDistributions?: { localizedAspectValue: string; matchCount: number }[];
    }[];
  };
}

export class EbayClient {
  private token: { value: string; exp: number } | null = null;

  constructor(
    private readonly opts: {
      clientId: string;
      clientSecret: string;
      apiBase: string;
      categoryId: string;
      deliveryZip?: string;
      onCall?: () => void;
    },
  ) {}

  private shippingHeaders() {
    const headers: Record<string, string> = {};
    if (this.opts.deliveryZip) headers['X-EBAY-C-ENDUSERCTX'] = 'contextualLocation=' + encodeURIComponent('country=FR,zip=' + this.opts.deliveryZip);
    return headers;
  }
  async item(id: string): Promise<ItemDetail> {
    const url = this.opts.apiBase + '/buy/browse/v1/item/' + encodeURIComponent(id);
    const load = async () =>
      requestJson<ItemDetail>(url, {
        headers: {
          Authorization: 'Bearer ' + (await this.getToken()),
          'X-EBAY-C-MARKETPLACE-ID': EBAY_MARKETPLACE,
          'Accept-Language': 'fr-FR',
          ...this.shippingHeaders(),
        },
        onAttempt: this.opts.onCall,
        retries: 0,
        timeoutMs: 6000,
      });
    const data = await load().catch((e) => {
      if (!(e instanceof HttpError) || e.status !== 401) throw e;
      this.token = null;
      return load();
    });
    return { ...data, deliveryZip: this.opts.deliveryZip };
  }

  private async getToken() {
    if (this.token && this.token.exp > Date.now()) return this.token.value;
    const basic = Buffer.from(`${this.opts.clientId}:${this.opts.clientSecret}`).toString('base64');
    const d = await requestJson<{ access_token: string; expires_in: number }>(`${this.opts.apiBase}/identity/v1/oauth2/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope',
      retries: 1,
      onAttempt: this.opts.onCall,
    });
    this.token = { value: d.access_token, exp: Date.now() + (d.expires_in - 120) * 1000 };
    return this.token.value;
  }

  /**
   * Recherche des annonces à prix fixe sur eBay.fr, articles situés en France, en euros.
   * Avec `language`, eBay filtre lui-même sur l'aspect « Langue : Français ».
   */
  async search(q: string, language: LanguageAspect | null, offset = 0): Promise<EbaySearchResult> {
    const params = new URLSearchParams({
      q,
      category_ids: this.opts.categoryId,
      limit: '200',
      offset: String(offset),
      fieldgroups: 'MATCHING_ITEMS,ASPECT_REFINEMENTS',
      filter: 'buyingOptions:{FIXED_PRICE},itemLocationCountry:FR,priceCurrency:EUR,price:[1..]',
    });
    if (language) params.set('aspect_filter', `categoryId:${this.opts.categoryId},${language.name}:{${language.value}}`);
    const call = async () =>
      requestJson<SearchResponse>(`${this.opts.apiBase}/buy/browse/v1/item_summary/search?${params}`, {
        headers: {
          Authorization: `Bearer ${await this.getToken()}`,
          'X-EBAY-C-MARKETPLACE-ID': EBAY_MARKETPLACE,
          'Accept-Language': 'fr-FR',
          ...this.shippingHeaders(),
        },
        onAttempt: this.opts.onCall,
      });
    let d: SearchResponse;
    try {
      d = await call();
    } catch (e) {
      // Jeton expiré ou révoqué côté eBay : un seul renouvellement
      if (e instanceof HttpError && e.status === 401 && this.token) {
        this.token = null;
        d = await call();
      } else throw e;
    }
    return {
      nextOffset: d.next ? offset + 200 : undefined,
      total: d.total ?? d.itemSummaries?.length ?? 0,
      items: (d.itemSummaries ?? []).map((item) => ({ ...item, deliveryZip: this.opts.deliveryZip })),
      aspects: (d.refinement?.aspectDistributions ?? []).map((a) => ({
        name: a.localizedAspectName,
        values: (a.aspectValueDistributions ?? []).map((v) => ({ value: v.localizedAspectValue, count: v.matchCount })),
      })),
    };
  }
}

/** Trouve, dans les aspects renvoyés par eBay, celui de la langue et sa valeur « Français ». */
export function findLanguageAspect(aspects: EbaySearchResult['aspects']): LanguageAspect | null {
  const lang = aspects.find((a) => /^(langue|language|langue de la carte)/i.test(a.name.trim()));
  if (!lang) return null;
  const fr = lang.values.find((v) => /^fran[cç]ais/i.test(v.value.trim()) || /^french$/i.test(v.value.trim()));
  return fr ? { name: lang.name, value: fr.value } : null;
}
