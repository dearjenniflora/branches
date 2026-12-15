CREATE TABLE IF NOT EXISTS postal_support (
  id INTEGER PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('help', 'idea')),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 600),
  email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS postal_support_time ON postal_support(created_at DESC, id DESC);
