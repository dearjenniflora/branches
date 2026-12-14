CREATE TABLE IF NOT EXISTS postal_accounts (
  username TEXT PRIMARY KEY,
  proof_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS postal_sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL REFERENCES postal_accounts(username),
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS postal_expiry ON postal_sessions(expires);
CREATE TABLE IF NOT EXISTS postal_trees (
  tree_id TEXT PRIMARY KEY REFERENCES trees(id),
  username TEXT NOT NULL REFERENCES postal_accounts(username)
);
CREATE INDEX IF NOT EXISTS postal_user ON postal_trees(username);

-- Only the payment service may insert a verified purchase. One permanent grant per tree.
CREATE TABLE IF NOT EXISTS album_purchases (
  tree_id TEXT PRIMARY KEY REFERENCES trees(id),
  provider_reference TEXT UNIQUE NOT NULL,
  amount_fen INTEGER NOT NULL CHECK (amount_fen = 299),
  settled_at TEXT NOT NULL
);
