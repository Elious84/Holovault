CREATE TABLE reviews (fingerprint TEXT PRIMARY KEY, card_id TEXT NOT NULL, verdict TEXT NOT NULL, checked TEXT NOT NULL); CREATE INDEX reviews_card ON reviews(card_id);
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
