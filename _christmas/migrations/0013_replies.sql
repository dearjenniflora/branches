-- Existing greetings have no authenticated return address.
ALTER TABLE messages ADD COLUMN return_hash TEXT;
CREATE TABLE postal_replies (
  id INTEGER PRIMARY KEY,
  message_id INTEGER NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 360),
  sent_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  opened INTEGER NOT NULL DEFAULT 0 CHECK(opened IN (0,1))
);
CREATE INDEX postal_replies_inbox ON postal_replies(recipient,id DESC);
CREATE INDEX postal_replies_unread ON postal_replies(recipient) WHERE opened=0;
