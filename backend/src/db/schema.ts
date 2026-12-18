// Types des tables, utilisés par Kysely (requêtes typées, portables vers PostgreSQL).
import type { Generated, Insertable, Selectable, Updateable } from 'kysely';

export type Segment = 'raw' | 'raw_nm' | 'graded_10' | 'graded_9' | 'graded_other';
export const SEGMENTS: Segment[] = ['raw', 'raw_nm', 'graded_10', 'graded_9', 'graded_other'];

export interface SetsTable {
  id: string;
  name: string;
  serie_id: string | null;
  serie_name: string | null;
  release_date: string | null;
  card_count_official: number | null;
  card_count_total: number | null;
  logo_url: string | null;
  symbol_url: string | null;
  updated_at: string;
}

export interface CardsTable {
  id: string;
  lang: string;
  name: string;
  local_id: string;
  set_id: string;
  rarity: string | null;
  category: string | null;
  illustrator: string | null;
  types_json: string;
  hp: number | null;
  image_base: string | null;
  in_universe: number;
  catalog_updated_at: string;
  price_checked_at: string | null;
  price_status: string | null;
}

interface PriceStats {
  separated:Generated<number>;
  offers: number;
  price_min: number | null;
  price_p25: number | null;
  price_median: number | null;
  price_mean: number | null;
  price_p75: number | null;
  price_max: number | null;
}

export interface PriceSnapshotsTable extends PriceStats {
  id: Generated<number>;
  card_id: string;
  source: string;
  segment: Segment;
  captured_at: string;
  currency: string;
  lang_method: string;
}

export interface PriceLatestTable extends PriceStats {
  evidence:string|null;
  card_id: string;
  segment: Segment;
  source: string;
  captured_at: string;
  offers_total: number | null;
  change_24h: number | null;
  change_7d: number | null;
  change_30d: number | null;
  change_1y: number | null;
  lang_method: string;
}

export interface ListingsSampleTable {
  exclusion:string|null;
  first_seen: string | null;
  previous_price: number | null;
  changed_at: string | null;
  ends_at: string | null;
  card_id: string;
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

export interface MarketIndexTable {
  day: string;
  index_value: number;
  total_value: number;
  avg_price: number;
  cards: number;
  computed_at: string;
}

export interface CardViewsTable {
  card_id: string;
  day: string;
  views: number;
}

export interface ApiUsageTable {
  provider: string;
  day: string;
  calls: number;
  errors: number;
}

export interface ProviderStatusTable {
  provider: string;
  last_success_at: string | null;
  last_error_at: string | null;
  last_error: string | null;
  consecutive_failures: number;
  paused_until: string | null;
}

export interface ProviderMetaTable {
  provider: string;
  key: string;
  value: string;
  updated_at: string;
}

export interface JobRunsTable {
  id: Generated<number>;
  job: string;
  started_at: string;
  finished_at: string | null;
  status: string;
  details: string | null;
}

export interface UsersTable {
  id: Generated<number>;
  email: string;
  display_name: string;
  password_hash: string;
  created_at: string;
  updated_at: string;
}

export interface SessionsTable {
  id_hash: string;
  user_id: number;
  created_at: string;
  expires_at: string;
  last_seen_at: string;
  user_agent: string | null;
}

export interface WatchlistTable {
  below_active: Generated<number>;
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

export interface Database {
 outcomes: {day:string;cohort:string;card_id:string;horizon:number;baseline:number;observed:string;due:string;deadline:string;closing:number|null;closed:string|null};
 trades: {id:Generated<number>;user_id:number;card_id:string;segment:Segment;kind:'buy'|'sell';day:string;quantity:number;unit:number;fees:number};
 push_devices: {endpoint:string;user_id:number;keys_json:string;pending:number};
 radars: {id:string;user_id:number;filters:string;created_at:string};
 reviews: {fingerprint:string;card_id:string;verdict:string;checked:string};
  collection_quality: { card_id: string; checked_at: string; received: number; accepted: number; incomplete: number };
  notifications: NotificationRow;
  alert_email: { user_id: number; email: string };
  deals: Deal & {separated:Generated<number>};
  sets: SetsTable;
  cards: CardsTable;
  price_snapshots: PriceSnapshotsTable;
  price_latest: PriceLatestTable;
  listings_sample: ListingsSampleTable;
  market_index: MarketIndexTable & {separated:Generated<number>};
  card_views: CardViewsTable;
  api_usage: ApiUsageTable;
  provider_status: ProviderStatusTable;
  provider_meta: ProviderMetaTable;
  job_runs: JobRunsTable;
  users: UsersTable;
  sessions: SessionsTable;
  watchlist: WatchlistTable;
}

export type Card = Selectable<CardsTable>;
export type NewCard = Insertable<CardsTable>;
export type CardSet = Selectable<SetsTable>;
export type User = Selectable<UsersTable>;
export type UserUpdate = Updateable<UsersTable>;
export type PriceLatest = Selectable<PriceLatestTable>;
export type WatchItem = Selectable<WatchlistTable>;
export interface Deal {
  verified_at:string|null;
  shipping:number|null;delivery_zip:string|null;
  evidence:string|null;
  card_id: string;
  item_id: string;
  segment: Segment;
  title: string;
  url: string;
  price: number;
  median: number;
  offers: number;
  discount: number;
  captured_at: string;
  ends_at: string | null;
}
export interface NotificationRow {
  user_id: number;
  card_id: string;
  event_key: string;
  segment: Segment;
  created_at: string;
  price: number;
  threshold: number | null;
  url: string | null;
  seen: Generated<number>;
}
