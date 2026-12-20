-- Poster consent never grants publication on the public lights page.
ALTER TABLE messages ADD COLUMN poster_ok INTEGER NOT NULL DEFAULT 0 CHECK (poster_ok IN (0,1));
-- Numbers describe individual envelopes, never a sender or an account.
CREATE TABLE postal_anonymous (
  message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  tree_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  UNIQUE(tree_id, number)
);
INSERT INTO postal_anonymous(message_id, tree_id, number)
  SELECT id, tree_id, row_number() OVER (PARTITION BY tree_id ORDER BY id)
  FROM messages WHERE author='匿名的朋友';
CREATE TRIGGER number_anonymous AFTER INSERT ON messages WHEN NEW.author='匿名的朋友'
BEGIN
  INSERT INTO postal_anonymous(message_id,tree_id,number)
    VALUES(NEW.id,NEW.tree_id,1+COALESCE((SELECT max(number) FROM postal_anonymous WHERE tree_id=NEW.tree_id),0));
END;
