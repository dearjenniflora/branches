-- Encrypted directory entries are separate from both login proofs and mail preferences.
CREATE TABLE IF NOT EXISTS postal_contacts (
  username TEXT PRIMARY KEY REFERENCES postal_accounts(username) ON DELETE CASCADE,
  sealed_email TEXT NOT NULL
);
