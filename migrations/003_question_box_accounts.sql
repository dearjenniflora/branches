-- Only the account service verifies identity. No credentials are copied.
CREATE TABLE IF NOT EXISTS question_box_accounts (
  box_id TEXT PRIMARY KEY REFERENCES question_boxes(id) ON DELETE CASCADE,
  username TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS question_boxes_by_account ON question_box_accounts(username);
CREATE INDEX IF NOT EXISTS questions_by_device ON questions(submitter_hash, created_at DESC)
  WHERE submitter_hash IS NOT NULL;
