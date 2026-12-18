-- Existing year-end cards have no graduation message.
ALTER TABLE impression_cards ADD COLUMN wish TEXT NOT NULL DEFAULT '';
