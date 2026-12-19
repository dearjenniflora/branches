-- Only aggregate progress is reported. No tree, message, account or destination.
CREATE TABLE IF NOT EXISTS postal_funnel (
  day TEXT NOT NULL,
  flow TEXT NOT NULL,
  browser TEXT NOT NULL,
  stage INTEGER NOT NULL,
  actions INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day,flow,browser)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS postal_funnel_start (
  id INTEGER PRIMARY KEY CHECK(id=1), started TEXT NOT NULL
);
INSERT OR IGNORE INTO postal_funnel_start VALUES(1,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
