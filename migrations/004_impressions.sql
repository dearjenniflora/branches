CREATE TABLE IF NOT EXISTS impression_books (
  id TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  year INTEGER NOT NULL,
  name TEXT NOT NULL,
  open INTEGER NOT NULL DEFAULT 1,
  UNIQUE(owner_hash, year)
);
CREATE TABLE IF NOT EXISTS impression_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient TEXT NOT NULL REFERENCES impression_books(id),
  sender TEXT NOT NULL REFERENCES impression_books(id),
  first TEXT NOT NULL,
  now TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (recipient <> sender),
  UNIQUE (recipient, sender)
);
CREATE INDEX IF NOT EXISTS impression_by_book ON impression_cards(recipient, id DESC);
