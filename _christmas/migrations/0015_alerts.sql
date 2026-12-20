-- Default transactional reply notifications. Never store plaintext addresses or email tokens.
CREATE TABLE IF NOT EXISTS postal_alerts (
  recipient TEXT PRIMARY KEY, destination TEXT,
  cancellation TEXT UNIQUE, active INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS postal_email_jobs (
  reply_id INTEGER PRIMARY KEY REFERENCES postal_replies(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL, subscription TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
  due INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS email_due ON postal_email_jobs(due);
CREATE TRIGGER IF NOT EXISTS postal_queue_email AFTER INSERT ON postal_replies
BEGIN
  INSERT INTO postal_email_jobs(reply_id, recipient, subscription)
    SELECT NEW.id, recipient, cancellation FROM postal_alerts WHERE recipient=NEW.recipient AND active=1;
END;
