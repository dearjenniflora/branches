CREATE TABLE IF NOT EXISTS question_boxes (
  id TEXT PRIMARY KEY,
  owner_token_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  greeting TEXT NOT NULL DEFAULT '',
  is_open INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  box_id TEXT NOT NULL,
  submitter_hash TEXT,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  answer TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  answered_at TEXT,
  FOREIGN KEY (box_id) REFERENCES question_boxes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS questions_by_box_status
  ON questions (box_id, status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS questions_unique_submission
  ON questions (box_id, submitter_hash, content)
  WHERE submitter_hash IS NOT NULL;
-- Only the account service verifies identity. No credentials are copied.
CREATE TABLE IF NOT EXISTS question_box_accounts (
  box_id TEXT PRIMARY KEY REFERENCES question_boxes(id) ON DELETE CASCADE,
  username TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS question_boxes_by_account ON question_box_accounts(username);
CREATE INDEX IF NOT EXISTS questions_by_device ON questions(submitter_hash, created_at DESC)
  WHERE submitter_hash IS NOT NULL;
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
  wish TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (recipient <> sender),
  UNIQUE (recipient, sender)
);
CREATE INDEX IF NOT EXISTS impression_by_book ON impression_cards(recipient, id DESC);
