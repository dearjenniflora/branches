CREATE TABLE trees (
  id TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 30),
  greeting TEXT NOT NULL CHECK (length(greeting) <= 140),
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE,
  tree_id TEXT NOT NULL REFERENCES trees(id),
  visitor_id TEXT NOT NULL,
  author TEXT NOT NULL CHECK (length(author) BETWEEN 1 AND 24),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 360),
  share_ok INTEGER NOT NULL DEFAULT 0 CHECK (share_ok IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX messages_tree ON messages(tree_id, id DESC);
CREATE INDEX messages_public ON messages(tree_id, id DESC) WHERE share_ok = 1;

CREATE TABLE visits (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL CHECK (count > 0)
);

-- Add rows only after verifying payment with the provider.
CREATE TABLE payments (
  provider_reference TEXT PRIMARY KEY,
  tree_id TEXT NOT NULL UNIQUE REFERENCES trees(id),
  amount_fen INTEGER NOT NULL CHECK (amount_fen = 490),
  settled_at TEXT NOT NULL
);
