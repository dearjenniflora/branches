-- A single row per browser and Beijing day. Never store referral URLs or IPs.
CREATE TABLE activity_daily (
  day TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  guest INTEGER NOT NULL DEFAULT 0,
  qr INTEGER NOT NULL DEFAULT 0,
  posters INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, visitor_id)
) WITHOUT ROWID;

CREATE INDEX trees_time ON trees(created_at DESC, id DESC);
CREATE INDEX messages_time ON messages(created_at DESC, id DESC);
CREATE INDEX messages_sender ON messages(visitor_id, created_at);
