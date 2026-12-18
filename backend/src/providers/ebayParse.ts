// Analyse des annonces eBay France : pertinence, langue, état/grade, statistiques.
// Fonctions pures (sans réseau) : testées dans src/tests/ebayParse.test.ts.
import type { Segment } from '../db/schema.ts';

export interface EbayItemSummary {
  deliveryZip?: string;
  shippingOptions?: { shippingCost?: EbayItemSummary['price']; type?: string }[];
  seller?: { feedbackScore?: number; username?: string };
  itemEndDate?: string;
  itemId: string;
  title: string;
  price?: { value: string; currency: string; convertedFromCurrency?: string; convertedFromValue?: string };
  itemWebUrl?: string;
  condition?: string;
  conditionId?: string;
  itemLocation?: { country?: string };
  buyingOptions?: string[];
}

export interface CardQuery {
  name: string; // nom français, ex. « Dracaufeu-ex »
  localId: string; // ex. « 199 » ou « 004 » ou « TG05 »
  setTotal?: number | null;
}

export interface ParsedListing {
  shipping?: number | null;
  deliveryZip?: string;
  sellerKey?: string;
  feedback?: number;
  endsAt?: string;
  itemId: string;
  title: string;
  price: number;
  currency: string;
  url: string;
  condition: string | null;
  segment: Segment;
  segments: Segment[]; // un seul état par annonce
  grade: string | null;
}

export const normalize = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'`]/g, "'").replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();

/** Mots-clés des cartes « mécaniques » qui distinguent deux cartes du même Pokémon */
const MECHANICS = ['ex', 'gx', 'v', 'vmax', 'vstar', 'v union', 'lv x', 'break', 'prime', 'tag team', 'radieux', 'obscur', 'brillant', 'mega', 'méga'];

/** Langues autres que le français : l'annonce est écartée si l'une apparaît comme mot isolé */
const FOREIGN =
  /\b(jap|japon|japonais|japonaise|japanese|japan|jp|jpn|anglais|anglaise|english|eng|chinois|chinoise|chinese|coreen|coreenne|korean|allemand|allemande|german|deutsch|italien|italienne|italian|espagnol|espagnole|spanish|portugais|portuguese|thai|indonesien|indonesian)\b/;
const FRENCH = /\b(fr|vf|francais|francaise|version francaise|french)\b/;

/** Annonces qui ne sont pas une carte seule et authentique */
const EXCLUDED =
  /\b(contrefacons?|imitation|factice|bootleg|proxie|non officielle?|non authentique|counterfeit|fac simile|copies?|reproductions?|pack|paire|trio|ensemble|lot de|deux cartes|trois cartes|prevente|pre vente|precommande|pre commande|presale|pre order|preorder|reservation|reservee?|duo|bundle|\d+ cartes|lot|lots|proxy|proxies|custom|fake|faux|fausse|replique|replica|repro|reproduction|orica|fan art|fanart|metal|metallique|gold metal|jumbo|geante|oversize|booster|boosters|display|coffret|etb|blister|tin|pokebox|au choix|a choisir|choisissez|choix|pick|playset|code|digital|online|tcg live|sticker|autocollant|classeur|portfolio|sleeve|toploader|print|impression|poster|affiche|cosplay|figurine|peluche|plush)\b/;

const GRADERS = /\b(psa|pca|cgc|bgs|beckett|sgc|ace|ccc|collect aura|tag|ags|gma|mnt|ksa|gem mint)\b/;
const GRADE =
  /\b(psa|pca|cgc|bgs|beckett|sgc|ace|ccc|collect aura|tag|ags|gma|mnt|ksa)\s*(?:gem\s*mint|mint|nm\s*mt|pristine|black label)?\s*(10|9\.5|9|8\.5|8|7\.5|7|6|5|4|3|2|1)(?![\d.])/;
const NEAR_MINT = /\b(nm|near mint|mint|neuf|neuve|parfait etat|comme neuf|comme neuve|etat neuf|sortie de booster|sortie booster|fresh pull)\b/;

const stripZeros = (s: string) => s.replace(/^0+(?=\d)/, '');

/** Vrai si le titre désigne bien la carte cherchée (nom, mécanique, numéro). */
export function isRelevant(titleRaw: string, q: CardQuery): boolean {
  const title = normalize(titleRaw);
  const name = normalize(q.name);
  // Même numéro possible sur deux variantes. Les indices explicites doivent concorder.
  for (const marker of ['alola', 'galar', 'hisui', 'paldea', 'mega', 'obscur', 'radieux', 'brillant', 'vmax', 'vstar', 'v', 'ex', 'gx', 'break']) {
    const pattern = new RegExp('\\b' + marker + '\\b');
    if (pattern.test(title) !== pattern.test(name)) return false;
  }
  const words = name.split(' ').filter((w) => w.length > 0);
  const mech = words.filter((w) => MECHANICS.includes(w));
  const core = words.filter((w) => !MECHANICS.includes(w) && w.length > 1);
  if (!core.length) return false;
  if (!core.every((w) => new RegExp(`\\b${escapeRe(w)}\\b`).test(title))) return false;
  if (mech.length && !mech.every((w) => new RegExp(`\\b${escapeRe(w)}\\b`).test(title))) return false;
  // Sans mécanique dans le nom, refuser « Dracaufeu ex », « Dracaufeu V »… (une autre carte)
  if (!mech.length) {
    const last = core[core.length - 1] as string;
    const after = title.split(new RegExp(`\\b${escapeRe(last)}\\b`))[1] || '';
    if (/^\s*(ex|gx|v|vmax|vstar|break)\b/.test(after)) return false;
  }
  // Numéro de carte
  const local = normalize(q.localId);
  const num = /^\d+$/.test(local) ? stripZeros(local) : local;
  const fractions = [...title.matchAll(/\b([a-z]{0,3}\d{1,3})\s*\/\s*([a-z]{0,3}\d{1,3})\b/g)];
  if (fractions.length) {
    const m = fractions[0]!;
    return fractions.length === 1 && stripZeros(m[1]!) === num && (!q.setTotal || Number(m[2]) === q.setTotal);
  }
  if (q.setTotal || title.includes('/')) return false;
  return new RegExp(`(^|[^\\d.,])(#|n°|no\\.?\\s*)?0*${escapeRe(num)}(?![\\d.,]|\\s*(€|eur|euros|%|cm|mm|x\\b))`).test(title);
}

export function languageOf(titleRaw: string): 'fr' | 'foreign' | 'unknown' {
  const t = normalize(titleRaw);
  if (FOREIGN.test(t)) return 'foreign';
  if (FRENCH.test(t)) return 'fr';
  return 'unknown';
}

export function isExcluded(titleRaw: string) {
  return EXCLUDED.test(normalize(titleRaw));
}

/** Grade lu dans le titre, ex. « PCA 10 », ou null. conditionId 2750 = gradée sur eBay. */
export function gradeOf(titleRaw: string, conditionId?: string): { graded: boolean; label: string | null; value: number | null } {
  const t = normalize(titleRaw);
  const m = t.replace(/(\d),(\d)/g, '$1.$2').match(GRADE);
  if (m) return { graded: true, label: `${(m[1] as string).toUpperCase()} ${m[2]}`, value: Number(m[2]) };
  if (conditionId === '2750' || GRADERS.test(t)) return { graded: true, label: null, value: null };
  return { graded: false, label: null, value: null };
}

export function segmentsOf(titleRaw: string, conditionId?: string): { primary: Segment; all: Segment[]; grade: string | null } {
  const g = gradeOf(titleRaw, conditionId);
  if (g.graded) {
    const s: Segment = g.value === 10 ? 'graded_10' : g.value !== null && g.value >= 9 ? 'graded_9' : 'graded_other';
    return { primary: s, all: [s], grade: g.label };
  }
  const primary = NEAR_MINT.test(normalize(titleRaw)) ? 'raw_nm' : 'raw';
  return { primary, all: [primary], grade: null };
}

/**
 * Filtre et classe les annonces d'une recherche.
 * languageFromAspect = true quand eBay a déjà filtré sur l'aspect « Langue : Français » :
 * on écarte alors seulement les titres qui annoncent une autre langue. Sinon, le titre doit annoncer le français.
 */
export function parseListings(items: EbayItemSummary[], q: CardQuery, languageFromAspect: boolean): ParsedListing[] {
  const out: ParsedListing[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    if (!it.itemId || !it.title) continue;
    const t = normalize(it.title);
    if (it.seller?.feedbackScore !== undefined && !(it.seller.feedbackScore > 0)) continue;
    if (
      /\b(?:fr|vf)\s*[/+&]\s*(?:en|it|es|de|pt)\b|\b(?:en|it|es|de|pt)\s*[/+&]\s*(?:fr|vf)\b|\b(?:uk|usa|en anglais|international|multilingue|eu version|chs|cht|chn|japones|taiwan|kor)\b/.test(
        t,
      )
    )
      continue;
    if (/\s\+\s|\b(?:gradee?|graded|slab|certifiee?|notation|note)\b/.test(t) && !gradeOf(t).label) continue;
    if (/🇬🇧|🇺🇸|🇩🇪|🇮🇹|🇰🇷|🇨🇳|🇪🇸|🇯🇵/.test(t)) continue;
    if (
      /\b(reverse|revers[e]? holo|1(?:ere|re|st)? edition|edition 1|premiere edition|first edition|shadowless|stamped|estampillee?|signee?|dedicacee?|misprint|erreur|reprint|copie|x\s*\d+|\d+\s*x|potentiel(?:le)?|probable|peut etre|ita|deu|esp|kor|cn|kr|us)\b/.test(
        t,
      )
    )
      continue;
    if (
      NEAR_MINT.test(t) &&
      /\b(blanchiment|blanchi[es]*|defauts?|traces?|rayures?|coins? blancs?|pliures?|non mint|pas neuve?|abimee?|pliee?|rayee?|played|poor|damaged|mp|hp|lp|good|excellent|bon etat)\b/.test(
        t,
      )
    )
      continue;
    if ((t.match(new RegExp(GRADERS.source, 'g')) ?? []).filter((g) => g !== 'gem mint').length > 1) continue;
    if (it.itemWebUrl && !/^https:\/\/(?:www\.)?ebay\.(?:fr|com)\/itm\//i.test(it.itemWebUrl)) continue;
    if (!it.price || it.price.convertedFromCurrency || it.price.convertedFromValue || it.price.currency !== 'EUR') continue;
    const price = Number(it.price.value);
    if (!Number.isFinite(price) || price <= 0) continue;
    if (it.itemLocation?.country && it.itemLocation.country !== 'FR') continue;
    if (it.buyingOptions && !it.buyingOptions.includes('FIXED_PRICE')) continue;
    if (isExcluded(it.title) || !isRelevant(it.title, q)) continue;
    const lang = languageOf(it.title);
    if (lang === 'foreign') continue;
    if (!languageFromAspect && lang !== 'fr') continue;
    if (seen.has(it.itemId)) continue;
    seen.add(it.itemId);
    const seg = segmentsOf(it.title, it.conditionId);
    if (it.conditionId === '4000' && seg.primary.startsWith('graded')) continue;
    if (seg.primary.startsWith('graded') && (!seg.grade || /\b(non gradee?|ungraded|raw|possible|probable|potentiel|style|estim[eé]e?)\b/.test(t))) continue;
    out.push({
      itemId: it.itemId,
      shipping: it.deliveryZip ? shippingFor(it.shippingOptions) : null,
      deliveryZip: it.deliveryZip,
      sellerKey: it.seller?.username?.trim().toLowerCase() || undefined,
      feedback: it.seller?.feedbackScore,
      endsAt: it.itemEndDate,
      title: it.title,
      price,
      currency: 'EUR',
      url: it.itemWebUrl || `https://www.ebay.fr/itm/${encodeURIComponent(it.itemId.split('|')[1] || it.itemId)}`,
      condition: it.condition || null,
      segment: seg.primary,
      segments: seg.all,
      grade: seg.grade,
    });
  }
  return out;
}

export interface PriceStats {
  offers: number;
  price_min: number | null;
  price_p25: number | null;
  price_median: number | null;
  price_mean: number | null;
  price_p75: number | null;
  price_max: number | null;
}

const quantile = (sorted: number[], q: number) => {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return (sorted[lo] as number) + ((sorted[hi] as number) - (sorted[lo] as number)) * (pos - lo);
};
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Statistiques robustes : à partir de 5 annonces, les valeurs aberrantes (règle de Tukey sur les log-prix) sont écartées. */
export function priceStats(pricesIn: number[]): PriceStats {
  let prices = pricesIn.filter((p) => p > 0).sort((a, b) => a - b);
  if (prices.length >= 5) {
    const logs = prices.map(Math.log);
    const q1 = quantile(logs, 0.25);
    const q3 = quantile(logs, 0.75);
    const iqr = q3 - q1;
    prices = prices.filter((_, i) => (logs[i] as number) >= q1 - 1.5 * iqr && (logs[i] as number) <= q3 + 1.5 * iqr);
  }
  if (!prices.length) return { offers: 0, price_min: null, price_p25: null, price_median: null, price_mean: null, price_p75: null, price_max: null };
  return {
    offers: prices.length,
    price_min: round2(prices[0] as number),
    price_p25: round2(quantile(prices, 0.25)),
    price_median: round2(quantile(prices, 0.5)),
    price_mean: round2(prices.reduce((a, b) => a + b, 0) / prices.length),
    price_p75: round2(quantile(prices, 0.75)),
    price_max: round2(prices[prices.length - 1] as number),
  };
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Requête de recherche eBay pour une carte : nom FR sans tirets + numéro. */
export function buildQuery(q: CardQuery) {
  const local = /^\d+$/.test(q.localId) ? stripZeros(q.localId) : q.localId;
  return `pokemon ${q.name.replace(/[-_]/g, ' ')} ${local}`.replace(/\s+/g, ' ').trim();
}

/** Coût annoncé pour la destination de référence. Aucune conversion ni retrait local. */
export function shippingFor(options: EbayItemSummary['shippingOptions']) {
  const amounts: number[] = [];
  for (const { shippingCost: c, type } of options ?? []) {
    if ((type && type !== 'SHIPPING') || !c || c.currency !== 'EUR' || c.convertedFromCurrency || c.convertedFromValue || !/^\d+(?:\.\d{1,2})?$/.test(c.value))
      continue;
    const n = Number(c.value);
    if (Number.isFinite(n)) amounts.push(n);
  }
  return amounts.length ? Math.min(...amounts) : null;
}
