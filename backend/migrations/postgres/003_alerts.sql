ALTER TABLE watchlist ADD COLUMN below_active INTEGER NOT NULL DEFAULT 0;
CREATE TABLE alert_email (
 user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 email TEXT NOT NULL
);
CREATE TABLE notifications (
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
 event_key TEXT NOT NULL, segment TEXT NOT NULL, created_at TEXT NOT NULL,
 price DOUBLE PRECISION NOT NULL, threshold DOUBLE PRECISION,
 url TEXT, seen INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id, card_id, event_key)
);
CREATE INDEX notification_time ON notifications(user_id,created_at);
ALTER TABLE alert_email ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
