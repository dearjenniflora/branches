-- Private R2 object names never appear in public responses.
ALTER TABLE messages ADD COLUMN photo_key TEXT;
ALTER TABLE messages ADD COLUMN photo_only INTEGER NOT NULL DEFAULT 0 CHECK (photo_only IN (0, 1));
