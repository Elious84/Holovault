// Types des réponses de l'API HoloVault (miroir de backend/src/routes).
export type Segment = 'raw' | 'raw_nm' | 'graded_10' | 'graded_9' | 'graded_other';
export type Signal = 'strong' | 'buy' | 'watch' | 'hot' | 'avoid' | 'unpriced';
export type Period = '24h' | '7d' | '30d' | '90d' | '1y' | 'all';
export type Factor = 'momentum' | 'liquidity' | 'rarity' | 'appeal' | 'maturity' | 'price';

export interface Confidence{score:number;factors:{label:string;weight:number;points:number}[]}
export interface Price {
  confidence:Confidence|null;
  segment: Segment;
  median: number | null;
  min: number | null;
  max: number | null;
  mean: number | null;
  p25: number | null;
  p75: number | null;
  offers: number;
  offersTotal: number | null;
  capturedAt: string;
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  change1y: number | null;
  langMethod: 'aspect' | 'title' | string;
}

export interface CardRow {
  id: string;
  name: string;
  lang: string;
  localId: string;
  number: string;
  rarity: string | null;
  category: string | null;
  illustrator: string | null;
  types: string[];
  image: string | null;
  inUniverse: boolean;
  set: { id: string; name: string; serie: string | null; releaseDate: string | null; symbol: string | null; logo: string | null; total: number | null };
  price: Price | null;
  priceCheckedAt: string | null;
  priceStatus: string | null;
  score: { score: number | null; signal: Signal; factors: Record<Factor, number> | null; reasons: string[]; warnings: string[] };
}

export interface Listing {
  exclusion:string|null;
  first_seen:string|null;previous_price:number|null;changed_at:string|null;
  item_id: string;
  segment: Segment;
  title: string;
  price: number;
  currency: string;
  url: string;
  condition: string | null;
  grade: string | null;
  captured_at: string;
}

export interface WatchItem {
  user_id: number;
  card_id: string;
  added_at: string;
  price_at_add: number | null;
  segment: Segment;
  buy_price: number | null;
  quantity: number;
  alert_below: number | null;
  note: string | null;
}

export interface CardDetail {
 scores?:Record<Segment,CardRow['score']>;
  priceSources: {id:string; label:string; unavailable:boolean; quotes:Pick<Price,"median"|"segment"|"capturedAt"|"offers">[]}[];
  card: CardRow;
  /** Relevé eBay lancé à l'ouverture de la fiche (carte jamais relevée) */
  refreshing?: boolean;
  segments: Record<Segment, Price | null>;
  listings: Listing[];
  watch: WatchItem | null;
  links: { ebayActive: string; ebaySold: string; cardmarket: string };
  sources: { catalog: string; prices: string | null };
}

export interface HistoryPoint {
  t: string;
  median: number | null;
  min: number | null;
  max: number | null;
  p25: number | null;
  p75: number | null;
  offers: number;
}

export interface HorizonForecast {
  days: number;
  available: boolean;
  reason?: string;
  median?: number;
  low?: number;
  high?: number;
  changeMedian?: number;
  path?: { t: string; median: number; low: number; high: number }[];
}

export interface Forecast {
  segment: Segment;
  status: 'ok' | 'insufficient';
  reason?: string;
  current: number | null;
  currentAt: string | null;
  history: { minObservations?:number; minSpanDays?:number; observations: number; spanDays: number; firstAt: string | null };
  model?: { driftDaily: number; driftShrunk: number; volatilityDaily: number; r2: number };
  horizons: HorizonForecast[];
  confidence?: { score: number; label: 'faible' | 'moyenne' | 'élevée'; reasons: string[] };
  backtest?: { horizonDays: 7; tests: number; mape: number; coverage80: number } | null;
  supply?: { offersNow: number | null; change30d: number | null; trend: 'hausse' | 'baisse' | 'stable' | null };
  seasonality: { available: boolean; reason?: string };
  notes: string[];
}

export interface Overview {
  generatedAt: string;
  lastPriceAt: string | null;
  historySince: string | null;
  coverage: { catalog: number; universe: number; priced: number; freshDays: number };
  indicators: {
    totalValue: number | null;
    averagePrice: number | null;
    medianPrice: number | null;
    indexValue: number | null;
    change: Record<'24h' | '7d' | '30d' | '1y', number | null>;
  };
  signals: Partial<Record<Signal, number>>;
  movers: { period: '24h' | '7d' | '30d'; up: CardRow[]; down: CardRow[] };
  mostViewed: { views: number; card: CardRow }[];
  mostOffered: CardRow[];
  topPicks: CardRow[];
  byRarity: { rarity: string; cards: number; averagePrice: number; change30d: number | null }[];
}

export interface IndexPoint {
  day: string;
  index_value: number;
  total_value: number;
  avg_price: number;
  cards: number;
}

export interface Job {
  id: number;
  job: string;
  started_at: string;
  finished_at: string | null;
  status: string;
  details: string | null;
}

export interface Status {
 rotation?:{total:number;fresh:number;failed:number;unseen:number;overdue:number};
 cadence?:{covered:number;expected:number;late:boolean;meanMinutes?:number|null;cycles?:number;gaps?:{from:string;to:string}[]};
  /** Base de démonstration : historique simulé */
  demo?: boolean;
  serverTime: string;
  refreshMinutes: number;
  nextMarketAt: string | null;
  lastCycle: { status: string; at: string; reason?: string; refreshed?: number; failed?: number; calls?: number; error?: string; until?: string | null } | null;
  running: string[];
  ebay: { configured: boolean; marketplace: string; languageFilter: { method: 'aspect' | 'title'; name?: string; value?: string }; usageToday: { calls: number; errors: number }; dailyBudget: number };
  providers: { provider: string; last_success_at: string | null; last_error_at: string | null; last_error: string | null; consecutive_failures: number; paused_until: string | null }[];
  jobs: { catalog: Job | null; market: Job | null };
  data: { cards: number; universe: number; priced: number; snapshots: number; firstSnapshotAt: string | null; lastSnapshotAt: string | null };
}

export interface Meta {
  rarities: string[];
  types: string[];
  sets: { id: string; name: string; serie: string | null; releaseDate: string | null; cards: number }[];
  segments: Segment[];
  weights: Record<Factor, number>;
}

export interface User {
  id: number;
  email: string;
  display_name: string;
  created_at: string;
}

export interface CompareSeries {
  change:number|null;refreshing:boolean;
  segments: Record<Segment,Price|null>;
  card: CardRow;
  points: { t: string; v: number; base100: number | null }[];
}
