-- HoloVault v2 — schéma initial (SQLite).
-- Conventions : dates en ISO 8601 UTC (TEXT), montants en euros (REAL), JSON dans des TEXT.
-- Le SQL reste standard (pas de type propre à SQLite hors AUTOINCREMENT) pour faciliter un passage à PostgreSQL.

-- ───────────── Catalogue (TCGdex, langue française) ─────────────
CREATE TABLE sets (
  id                  TEXT PRIMARY KEY,
  name                TEXT NOT NULL,
  serie_id            TEXT,
  serie_name          TEXT,
  release_date        TEXT,
  card_count_official INTEGER,
  card_count_total    INTEGER,
  logo_url            TEXT,
  symbol_url          TEXT,
  updated_at          TEXT NOT NULL
);

CREATE TABLE cards (
  id                 TEXT PRIMARY KEY,          -- identifiant TCGdex, ex. sv03.5-199
  lang               TEXT NOT NULL DEFAULT 'fr',
  name               TEXT NOT NULL,             -- nom français officiel
  local_id           TEXT NOT NULL,             -- numéro dans l'extension
  set_id             TEXT NOT NULL REFERENCES sets(id),
  rarity             TEXT,
  category           TEXT,
  illustrator        TEXT,
  types_json         TEXT NOT NULL DEFAULT '[]',
  hp                 INTEGER,
  image_base         TEXT,                      -- visuel officiel FR (TCGdex), NULL si absent
  in_universe        INTEGER NOT NULL DEFAULT 1, -- 1 = suivie automatiquement, 0 = ajoutée par un utilisateur
  catalog_updated_at TEXT NOT NULL,
  price_checked_at   TEXT,                      -- dernier passage du relevé de prix
  price_status       TEXT                       -- ok | no_listings | error
);
CREATE INDEX idx_cards_set ON cards(set_id);
CREATE INDEX idx_cards_checked ON cards(price_checked_at);

-- ───────────── Prix (marché français uniquement) ─────────────
-- Un relevé = statistiques des annonces françaises d'une carte, pour un état donné, à un instant donné.
CREATE TABLE price_snapshots (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id       TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  source        TEXT NOT NULL,                  -- ebay_fr
  segment       TEXT NOT NULL,                  -- raw | raw_nm | graded_10 | graded_9 | graded_other
  captured_at   TEXT NOT NULL,
  currency      TEXT NOT NULL DEFAULT 'EUR',
  offers        INTEGER NOT NULL,               -- annonces retenues après filtrage
  price_min     REAL,
  price_p25     REAL,
  price_median  REAL,
  price_mean    REAL,
  price_p75     REAL,
  price_max     REAL,
  lang_method   TEXT NOT NULL                   -- aspect (filtre eBay « Langue ») | title (détection dans le titre)
);
CREATE INDEX idx_snap_card_seg_time ON price_snapshots(card_id, segment, captured_at);
CREATE INDEX idx_snap_time ON price_snapshots(captured_at);

-- Dernier relevé par carte et par état (dénormalisé pour les listes et le tableau de bord)
CREATE TABLE price_latest (
  card_id       TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  segment       TEXT NOT NULL,
  source        TEXT NOT NULL,
  captured_at   TEXT NOT NULL,
  offers        INTEGER NOT NULL,
  offers_total  INTEGER,                        -- annonces renvoyées par eBay avant filtrage
  price_min     REAL,
  price_p25     REAL,
  price_median  REAL,
  price_mean    REAL,
  price_p75     REAL,
  price_max     REAL,
  change_24h    REAL,
  change_7d     REAL,
  change_30d    REAL,
  change_1y     REAL,
  lang_method   TEXT NOT NULL,
  PRIMARY KEY (card_id, segment)
);

-- Échantillon des annonces du dernier relevé (pour vérifier les prix à la source)
CREATE TABLE listings_sample (
  card_id     TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  item_id     TEXT NOT NULL,
  segment     TEXT NOT NULL,
  title       TEXT NOT NULL,
  price       REAL NOT NULL,
  currency    TEXT NOT NULL,
  url         TEXT NOT NULL,
  condition   TEXT,
  grade       TEXT,
  captured_at TEXT NOT NULL,
  PRIMARY KEY (card_id, item_id)
);

-- Indice du marché français suivi (chaîné, base 100), une ligne par jour
CREATE TABLE market_index (
  day          TEXT PRIMARY KEY,
  index_value  REAL NOT NULL,
  total_value  REAL NOT NULL,
  avg_price    REAL NOT NULL,
  cards        INTEGER NOT NULL,
  computed_at  TEXT NOT NULL
);

-- Consultations des fiches sur HoloVault (« cartes les plus recherchées »)
CREATE TABLE card_views (
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  views   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (card_id, day)
);

-- ───────────── Fournisseurs de données ─────────────
CREATE TABLE api_usage (
  provider TEXT NOT NULL,
  day      TEXT NOT NULL,
  calls    INTEGER NOT NULL DEFAULT 0,
  errors   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, day)
);

CREATE TABLE provider_status (
  provider             TEXT PRIMARY KEY,
  last_success_at      TEXT,
  last_error_at        TEXT,
  last_error           TEXT,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  paused_until         TEXT
);

CREATE TABLE provider_meta (
  provider   TEXT NOT NULL,
  key        TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (provider, key)
);

CREATE TABLE job_runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  job         TEXT NOT NULL,
  started_at  TEXT NOT NULL,
  finished_at TEXT,
  status      TEXT NOT NULL,                    -- running | ok | partial | error | skipped
  details     TEXT
);
CREATE INDEX idx_job_runs_job ON job_runs(job, started_at);

-- ───────────── Comptes ─────────────
CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,           -- stocké en minuscules
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE sessions (
  id_hash      TEXT PRIMARY KEY,                -- SHA-256 du jeton : le jeton lui-même n'est jamais stocké
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  user_agent   TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE watchlist (
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id      TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  added_at     TEXT NOT NULL,
  price_at_add REAL,
  segment      TEXT NOT NULL DEFAULT 'raw',
  buy_price    REAL,
  quantity     INTEGER NOT NULL DEFAULT 1,
  alert_below  REAL,
  note         TEXT,
  PRIMARY KEY (user_id, card_id)
);
CREATE INDEX idx_watchlist_card ON watchlist(card_id);
