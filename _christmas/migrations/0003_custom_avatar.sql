-- Preserve the original short avatar IDs on existing trees.
ALTER TABLE trees ADD COLUMN custom_avatar TEXT
  CHECK (custom_avatar IS NULL OR length(custom_avatar) BETWEEN 1 AND 32768);
