ALTER TABLE listings_sample ADD COLUMN exclusion TEXT;
ALTER TABLE price_snapshots ADD COLUMN separated INTEGER NOT NULL DEFAULT 0;
ALTER TABLE price_latest ADD COLUMN separated INTEGER NOT NULL DEFAULT 0;
ALTER TABLE market_index ADD COLUMN separated INTEGER NOT NULL DEFAULT 0;
ALTER TABLE deals ADD COLUMN separated INTEGER NOT NULL DEFAULT 0;
UPDATE outcomes SET cohort = 'archive_' || cohort;
