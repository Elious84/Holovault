// Prévision statistique du prix d'une carte, à partir de son historique réel (relevés eBay.fr en base).
//
// Modèle : marche aléatoire géométrique avec tendance amortie.
//  1. tendance μ = pente d'une régression pondérée du log-prix (poids à demi-vie de 45 jours) ;
//  2. μ est rapproché de la tendance du marché tant que l'historique est court (rétrécissement) ;
//  3. la tendance s'amortit avec l'horizon (τ = 45 j) : une hausse récente ne se prolonge pas indéfiniment ;
//  4. volatilité σ = écart robuste (MAD) des variations de log-prix ramenées à un jour ;
//  5. fourchette à 80 % : exp(±1,28 σ √h) autour de la médiane.
// Une validation sur le passé (backtest) mesure l'erreur réelle du modèle sur la carte.
// Aucun chiffre n'est produit si l'historique est insuffisant.

const DAY = 864e5;
const Z80 = 1.2815515655446004;
const HALF_LIFE = 45;
const TAU = 45;
export const HORIZONS = [7, 30, 90] as const;
/** Historique minimal (jours couverts) pour chaque horizon */
export const MIN_SPAN: Record<number, number> = { 7: 14, 30: 30, 90: 90 };
export const MIN_OBSERVATIONS = 8;

export interface Obs {
  t: number; // ms
  v: number; // prix médian (€)
  offers?: number;
}

export interface HorizonForecast {
  days: number;
  available: boolean;
  reason?: string;
  median?: number;
  low?: number; // scénario baissier (10e centile)
  high?: number; // scénario haussier (90e centile)
  changeMedian?: number;
  path?: { t: string; median: number; low: number; high: number }[];
}

export interface ForecastResult {
  status: 'ok' | 'insufficient';
  reason?: string;
  current: number | null;
  currentAt: string | null;
  history: { minObservations:number; minSpanDays:number; observations: number; spanDays: number; firstAt: string | null };
  model?: { driftDaily: number; driftShrunk: number; volatilityDaily: number; r2: number };
  horizons: HorizonForecast[];
  confidence?: { score: number; label: 'faible' | 'moyenne' | 'élevée'; reasons: string[] };
  backtest?: { horizonDays: 7; tests: number; mape: number; coverage80: number } | null;
  supply?: { offersNow: number | null; change30d: number | null; trend: 'hausse' | 'baisse' | 'stable' | null };
  seasonality: { available: false; reason: string } | { available: true; monthEffect: number[] };
  notes: string[];
}

/** Une observation par jour (la dernière du jour). */
export function dailyObservations(points: { t: string; median: number | null; offers?: number }[]): Obs[] {
  const byDay = new Map<string, Obs>();
  for (const p of points) {
    if (!p.median || p.median <= 0) continue;
    byDay.set(p.t.slice(0, 10), { t: Date.parse(p.t), v: p.median, offers: p.offers });
  }
  return [...byDay.values()].sort((a, b) => a.t - b.t);
}

function fitTrend(obs: Obs[]) {
  const T = (obs[obs.length - 1] as Obs).t;
  const xs = obs.map((o) => (o.t - T) / DAY);
  const ys = obs.map((o) => Math.log(o.v));
  const ws = xs.map((x) => 0.5 ** (-x / HALF_LIFE));
  const sw = ws.reduce((a, b) => a + b, 0);
  const mx = xs.reduce((s, x, i) => s + x * (ws[i] as number), 0) / sw;
  const my = ys.reduce((s, y, i) => s + y * (ws[i] as number), 0) / sw;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  xs.forEach((x, i) => {
    const w = ws[i] as number;
    sxy += w * (x - mx) * ((ys[i] as number) - my);
    sxx += w * (x - mx) ** 2;
    syy += w * ((ys[i] as number) - my) ** 2;
  });
  const slope = sxx > 0 ? sxy / sxx : 0;
  const r2 = sxx > 0 && syy > 0 ? (sxy * sxy) / (sxx * syy) : 0;
  return { slope, r2 };
}

function robustVolatility(obs: Obs[]) {
  const r: number[] = [];
  for (let i = 1; i < obs.length; i++) {
    const dt = ((obs[i] as Obs).t - (obs[i - 1] as Obs).t) / DAY;
    if (dt <= 0) continue;
    r.push(Math.log((obs[i] as Obs).v / (obs[i - 1] as Obs).v) / Math.sqrt(dt));
  }
  if (!r.length) return 0.02;
  const med = [...r].sort((a, b) => a - b)[Math.floor(r.length / 2)] as number;
  const mad = [...r.map((x) => Math.abs(x - med))].sort((a, b) => a - b)[Math.floor(r.length / 2)] as number;
  const rms = Math.sqrt(r.reduce((s, x) => s + x * x, 0) / r.length);
  // MAD × 1,4826 estime σ sans être dominé par une annonce aberrante ; plancher pour ne jamais afficher une fourchette nulle
  return Math.max(0.004, Math.min(0.25, mad > 0 ? mad * 1.4826 : rms));
}

/** Tendance cumulée sur h jours, amortie */
const dampedDrift = (mu: number, h: number) => mu * TAU * (1 - Math.exp(-h / TAU));

function project(obs: Obs[], marketDrift: number, h: number) {
  const { slope, r2 } = fitTrend(obs);
  const sigma = robustVolatility(obs);
  const w = obs.length / (obs.length + 20);
  const mu = Math.max(-0.02, Math.min(0.02, w * slope + (1 - w) * marketDrift));
  const p0 = (obs[obs.length - 1] as Obs).v;
  const d = dampedDrift(mu, h);
  const band = Z80 * sigma * Math.sqrt(h);
  return { median: p0 * Math.exp(d), low: p0 * Math.exp(d - band), high: p0 * Math.exp(d + band), slope, mu, sigma, r2 };
}

/** Validation sur le passé : prévoit 7 jours à partir de chaque point d'arrêt et compare au prix réellement observé. */
function backtest(obs: Obs[], marketDrift: number) {
  const errors: number[] = [];
  let covered = 0;
  const last = (obs[obs.length - 1] as Obs).t;
  for (let k = 1; k <= 8; k++) {
    const cut = last - k * 7 * DAY;
    const train = obs.filter((o) => o.t <= cut - 7 * DAY);
    const target = obs.filter((o) => o.t <= cut).pop();
    if (!target || train.length < MIN_OBSERVATIONS || target.t - (train[train.length - 1] as Obs).t < 5 * DAY) continue;
    const h = (target.t - (train[train.length - 1] as Obs).t) / DAY;
    const p = project(train, marketDrift, h);
    errors.push(Math.abs(p.median - target.v) / target.v);
    if (target.v >= p.low && target.v <= p.high) covered++;
  }
  if (errors.length < 2) return null;
  return { horizonDays: 7 as const, tests: errors.length, mape: errors.reduce((a, b) => a + b, 0) / errors.length, coverage80: covered / errors.length };
}

function supplyTrend(obs: Obs[]) {
  const withOffers = obs.filter((o) => typeof o.offers === 'number');
  const lastO = withOffers[withOffers.length - 1];
  if (!lastO) return { offersNow: null, change30d: null, trend: null };
  const ref = withOffers.filter((o) => o.t <= lastO.t - 30 * DAY).pop();
  if (!ref || !ref.offers) return { offersNow: lastO.offers ?? null, change30d: null, trend: null };
  const ch = (lastO.offers as number) / ref.offers - 1;
  return { offersNow: lastO.offers ?? null, change30d: ch, trend: ch > 0.15 ? ('hausse' as const) : ch < -0.15 ? ('baisse' as const) : ('stable' as const) };
}

/**
 * @param obs observations quotidiennes de la carte
 * @param marketDrift tendance quotidienne du log de l'indice de marché (0 si inconnue)
 * @param marketSpanDays historique couvert par l'indice de marché (pour la saisonnalité)
 */
export function forecast(obs: Obs[], marketDrift = 0, marketSpanDays = 0, now = Date.now()): ForecastResult {
  const notes = [
    "Prévision statistique, pas une certitude : le marché des cartes est spéculatif et peut réagir à des événements imprévisibles (réimpression, annonce, tournoi).",
    'Les prix utilisés sont des prix demandés sur eBay.fr (annonces à prix fixe), pas des ventes conclues : eBay réserve ses données de ventes aux partenaires agréés.',
  ];
  const seasonality =
    marketSpanDays >= 365
      ? ({ available: false, reason: 'Effet saisonnier non significatif sur une seule année : estimation reportée à deux ans d’historique.' } as const)
      : ({ available: false, reason: `Saisonnalité non évaluable : ${Math.floor(marketSpanDays)} jours d'historique sur 365 nécessaires.` } as const);
  const last = obs[obs.length - 1];
  const first = obs[0];
  const spanDays = last && first ? (last.t - first.t) / DAY : 0;
  const base = {
    current: last?.v ?? null,
    currentAt: last ? new Date(last.t).toISOString() : null,
    history: { minObservations:MIN_OBSERVATIONS,minSpanDays:MIN_SPAN[7]!,observations: obs.length, spanDays: Math.floor(spanDays), firstAt: first ? new Date(first.t).toISOString() : null },
    seasonality,
    notes,
  };
  if (!last || obs.length < MIN_OBSERVATIONS || spanDays < MIN_SPAN[7]!) {
    return {
      ...base,
      status: 'insufficient',
      reason: `Données insuffisantes : ${obs.length} jour${obs.length > 1 ? 's' : ''} de relevé sur ${Math.floor(spanDays)} jours. Il faut au moins ${MIN_OBSERVATIONS} jours de relevé couvrant ${MIN_SPAN[7]} jours pour une première prévision à 7 jours.`,
      horizons: HORIZONS.map((d) => ({ days: d, available: false, reason: `${MIN_SPAN[d]} jours d'historique nécessaires` })),
      supply: supplyTrend(obs),
    };
  }
  if (now - last.t > 14 * DAY) {
    return {
      ...base,
      status: 'insufficient',
      reason: 'Dernier relevé de prix vieux de plus de 14 jours : pas de prévision sur une donnée périmée.',
      horizons: HORIZONS.map((d) => ({ days: d, available: false, reason: 'relevé trop ancien' })),
      supply: supplyTrend(obs),
    };
  }

  const horizons: HorizonForecast[] = HORIZONS.map((h) => {
    if (spanDays < MIN_SPAN[h]!) return { days: h, available: false, reason: `${MIN_SPAN[h]} jours d'historique nécessaires (${Math.floor(spanDays)} disponibles)` };
    const p = project(obs, marketDrift, h);
    const steps = h <= 7 ? h : h <= 30 ? 15 : 18;
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const d = (h * i) / steps;
      const q = project(obs, marketDrift, Math.max(d, 1e-6));
      return { t: new Date(last.t + d * DAY).toISOString(), median: round(q.median), low: round(i === 0 ? last.v : q.low), high: round(i === 0 ? last.v : q.high) };
    });
    return { days: h, available: true, median: round(p.median), low: round(p.low), high: round(p.high), changeMedian: p.median / last.v - 1, path };
  });

  const p30 = project(obs, marketDrift, 30);
  const bt = backtest(obs, marketDrift);
  const reasons: string[] = [];
  let score = Math.min(1, spanDays / 180) * 35 + Math.min(1, obs.length / 60) * 20 + (1 - Math.min(1, (p30.sigma * Math.sqrt(30)) / 0.5)) * 25 + p30.r2 * 5;
  reasons.push(`${obs.length} jours de relevé sur ${Math.floor(spanDays)} jours`);
  reasons.push(`Volatilité ${(p30.sigma * Math.sqrt(30) * 100).toFixed(0)} % sur 30 jours`);
  if (bt) {
    score += (1 - Math.min(1, bt.mape / 0.3)) * 15;
    reasons.push(`Erreur moyenne constatée à 7 jours : ${(bt.mape * 100).toFixed(1)} % (${bt.tests} tests)`);
  } else reasons.push('Pas encore assez de recul pour valider le modèle sur le passé');
  const s = Math.round(Math.max(0, Math.min(100, score)));
  return {
    ...base,
    status: 'ok',
    model: { driftDaily: p30.slope, driftShrunk: p30.mu, volatilityDaily: p30.sigma, r2: p30.r2 },
    horizons,
    confidence: { score: s, label: s >= 65 ? 'élevée' : s >= 40 ? 'moyenne' : 'faible', reasons },
    backtest: bt,
    supply: supplyTrend(obs),
  };
}

const round = (v: number) => Math.round(v * 100) / 100;

/** Tendance quotidienne du log de l'indice sur les 90 derniers jours (0 si inconnue). */
export function marketDriftFromIndex(series: { day: string; index_value: number }[]): number {
  if (series.length < 8) return 0;
  const obs = series.slice(-90).map((p) => ({ t: Date.parse(p.day), v: p.index_value }));
  return fitTrend(obs).slope;
}
