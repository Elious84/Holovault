CREATE TABLE deals (
 card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL, segment TEXT NOT NULL, title TEXT NOT NULL,
 url TEXT NOT NULL, price DOUBLE PRECISION NOT NULL, median DOUBLE PRECISION NOT NULL,
 offers INTEGER NOT NULL, discount DOUBLE PRECISION NOT NULL, captured_at TEXT NOT NULL,
 ends_at TEXT, PRIMARY KEY(card_id,item_id)
);
CREATE INDEX deals_time ON deals(captured_at);
