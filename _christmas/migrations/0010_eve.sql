-- An unused voucher can be gifted. Only a verified tree owner can redeem it.
CREATE TABLE eve_codes (
  digest TEXT PRIMARY KEY,
  tree_id TEXT UNIQUE REFERENCES trees(id)
);
CREATE TABLE eve_orders (
  tree_id TEXT PRIMARY KEY REFERENCES trees(id),
  receipt TEXT UNIQUE NOT NULL,
  invite TEXT UNIQUE,
  profile TEXT,
  sender TEXT NOT NULL,
  draft TEXT,
  card TEXT,
  locked_until INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  contributions INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX eve_queue ON eve_orders(locked_until) WHERE sent=0 AND draft IS NULL;
CREATE TABLE eve_notes (
  receipt TEXT NOT NULL REFERENCES eve_orders(receipt) ON DELETE CASCADE,
  contributor TEXT NOT NULL,
  memory TEXT NOT NULL,
  PRIMARY KEY(receipt, contributor)
);
CREATE TRIGGER eve_contribution AFTER INSERT ON eve_notes
BEGIN
  UPDATE eve_orders SET contributions=contributions+1 WHERE receipt=NEW.receipt;
END;
