ALTER TABLE listings_sample ADD COLUMN first_seen TEXT;
ALTER TABLE listings_sample ADD COLUMN previous_price DOUBLE PRECISION;
ALTER TABLE listings_sample ADD COLUMN changed_at TEXT;
ALTER TABLE listings_sample ADD COLUMN ends_at TEXT;
CREATE INDEX listings_age ON listings_sample(captured_at);
CREATE TABLE collection_quality (
 card_id TEXT PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
 checked_at TEXT NOT NULL, received INTEGER NOT NULL, accepted INTEGER NOT NULL,
 incomplete INTEGER NOT NULL
);
ALTER TABLE collection_quality ENABLE ROW LEVEL SECURITY;
