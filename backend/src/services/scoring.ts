// Score d'investissement HoloVault (0-100), calculé uniquement sur des données du marché français.
// Modèle transparent à 6 facteurs ; chaque facteur et chaque raison sont renvoyés à l'interface.
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const lerp = (x: number, x0: number, x1: number, y0: number, y1: number) => y0 + ((clamp(x, Math.min(x0, x1), Math.max(x0, x1)) - x0) / (x1 - x0)) * (y1 - y0);

export const WEIGHTS = { momentum: 0.25, liquidity: 0.2, rarity: 0.17, appeal: 0.16, maturity: 0.13, price: 0.09 } as const;
export type Factor = keyof typeof WEIGHTS;
export type Signal = 'strong' | 'buy' | 'watch' | 'hot' | 'avoid' | 'unpriced';

const RARITY: Record<string, number> = {
  'Méga Hyper Rare': 100,
  'Illustration spéciale rare': 95,
  'Rare Holo': 85,
  'Hyper rare': 78,
  'Chromatique ultra rare': 75,
  'Illustration rare': 72,
  'Magnifique rare': 70,
  Magnifique: 66,
  'Holo Rare VMAX': 62,
  'Shiny rare': 55,
  'Ultra Rare': 50,
};

// Noms français officiels
const ICONS = [
  'dracaufeu',
  'pikachu',
  'noctali',
  'mew',
  'mewtwo',
  'lugia',
  'rayquaza',
  'ectoplasma',
  'evoli',
  'nymphali',
  'mentali',
  'amphinobi',
  'gardevoir',
  'tortank',
  'florizarre',
  'dracolosse',
  'ronflex',
  'giratina',
  'arceus',
  'ho oh',
  'leviator',
];
const POPULAR = [
  'aquali',
  'voltali',
  'pyroli',
  'phyllali',
  'givrali',
  'mimiqui',
  'lucario',
  'tyranocif',
  'alakazam',
  'celebi',
  'jirachi',
  'darkrai',
  'zekrom',
  'reshiram',
  'sulfura',
  'electhor',
  'artikodin',
  'lanssorien',
  'carchacrok',
  'carmadura',
  'carapuce',
  'salameche',
  'bulbizarre',
  'psykokwak',
  'lokhlass',
  'latias',
  'latios',
  'kyogre',
  'groudon',
  'dialga',
  'palkia',
  'suicune',
  'entei',
  'raikou',
  'cizayox',
  'metalosse',
  'drattak',
  'feunard',
  'arcanin',
  'terapagos',
  'koraidon',
  'miraidon',
  'pechaminus',
  'zoroark',
  'trioxhydre',
  'hypocean',
  'magicarpe',
  'metamorph',
  'osselait',
  'melofee',
  'rondoudou',
  'togepi',
  'ondine',
  'erika',
  'cynthia',
  'lilie',
  'mashynn',
];

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[-_]/g, ' ');

export interface ScoreInput {
  confidence?: number | null;
  capturedAt?: string;
  name: string;
  category: string | null;
  rarity: string | null;
  releaseDate: string | null;
  median: number | null;
  offers: number;
  p25: number | null;
  p75: number | null;
  change7d: number | null;
  change30d: number | null;
}

export interface ScoreResult {
  score: number | null;
  signal: Signal;
  factors: Record<Factor, number> | null;
  reasons: string[];
  warnings: string[];
}

const pct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)} %`;

export function scoreCard(c: ScoreInput, now = Date.now()): ScoreResult {
  const reasons: string[] = [];
  const warnings: string[] = [];
  if (!c.median || c.offers === 0) {
    return { score: null, signal: 'unpriced', factors: null, reasons, warnings: ['Aucune annonce française exploitable au dernier relevé'] };
  }

  // Momentum : évolution de la médiane française sur 30 jours
  let momentum = 50;
  if (c.change30d === null) warnings.push('Historique trop court pour mesurer la tendance (30 jours nécessaires)');
  else {
    const m = c.change30d;
    momentum = m < 0 ? lerp(m, -0.3, 0, 12, 52) : m <= 0.2 ? lerp(m, 0, 0.2, 52, 96) : lerp(m, 0.2, 0.6, 96, 45);
    if (m > 0.03) reasons.push(`Médiane FR ${pct(m)} sur 30 jours`);
    if (m < -0.08) warnings.push(`Médiane FR en baisse (${pct(m)} sur 30 jours)`);
  }
  const overheated = (c.change7d !== null && c.change7d > 0.35) || (c.change30d !== null && c.change30d > 0.5);
  if (overheated) warnings.push('Hausse très rapide : risque de correction');

  // Liquidité : nombre d'annonces françaises et dispersion des prix
  let liquidity = lerp(Math.log(c.offers), 0, Math.log(40), 20, 95);
  if (c.p25 && c.p75) {
    const spread = (c.p75 - c.p25) / c.median;
    liquidity = clamp(liquidity - lerp(spread, 0.2, 1, 0, 25));
    if (spread > 0.8) warnings.push('Prix des annonces très dispersés');
  }
  if (c.offers >= 15) reasons.push(`${c.offers} offres françaises observées, sans garantie de revente`);
  if (c.offers <= 2) warnings.push(`Seulement ${c.offers} annonce${c.offers > 1 ? 's' : ''} française${c.offers > 1 ? 's' : ''} : prix peu représentatif`);

  const rarity = RARITY[c.rarity ?? ''] ?? 45;
  if (rarity >= 85) reasons.push(`Rareté recherchée : ${c.rarity}`);

  const n = norm(c.name);
  const has = (list: string[]) => list.some((k) => new RegExp(`\\b${k}\\b`).test(n));
  const appeal = has(ICONS) ? 100 : has(POPULAR) ? 76 : c.category === 'Dresseur' ? 62 : 42;
  if (appeal >= 76) reasons.push('Pokémon ou dresseur très demandé');

  let maturity = 60;
  if (c.releaseDate) {
    const months = (now - Date.parse(c.releaseDate)) / (30.44 * 864e5);
    if (months < 3) {
      maturity = 28;
      warnings.push('Extension très récente : réimpressions et offre abondante');
    } else if (months < 9) maturity = 55;
    else if (months < 36) {
      maturity = 92;
      reasons.push("Extension en fin de cycle d'impression");
    } else if (months < 96) maturity = 76;
    else {
      maturity = 72;
      reasons.push('Carte ancienne à la demande établie');
    }
  }

  const p = c.median;
  const price = p < 3 ? 15 : p < 10 ? 45 : p < 25 ? 68 : p < 400 ? 88 : p < 1500 ? 72 : 58;

  const factors: Record<Factor, number> = { momentum, liquidity, rarity, appeal, maturity, price };
  let score = (Object.keys(WEIGHTS) as Factor[]).reduce((s, k) => s + factors[k] * WEIGHTS[k], 0);
  if (overheated) score -= 10;
  if (c.offers <= 2) score -= 6;
  const rounded = Math.round(clamp(score));
  const age = now - Date.parse(c.capturedAt ?? '');
  const missing: string[] = [];
  if (c.offers < 15) missing.push('moins de 15 offres');
  if (!(c.confidence != null && c.confidence >= 80)) missing.push('confiance inconnue ou inférieure à 80/100');
  if (!(age >= 0 && age < 86400000)) missing.push('relevé de moins de 24 h requis');
  if (c.change30d == null || !Number.isFinite(c.change30d)) missing.push('variation à 30 jours indisponible');
  if (rounded >= 74 && !overheated && missing.length) warnings.unshift('Achat fort suspendu · ' + missing.join(', '));
  const signal: Signal = overheated ? 'hot' : rounded >= 74 ? (missing.length ? 'watch' : 'strong') : rounded >= 63 ? 'buy' : rounded >= 50 ? 'watch' : 'avoid';
  return {
    score: rounded,
    signal,
    factors: Object.fromEntries(Object.entries(factors).map(([k, v]) => [k, Math.round(v)])) as Record<Factor, number>,
    reasons: reasons.slice(0, 5),
    warnings,
  };
}
