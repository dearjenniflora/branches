-- Older visitors may already own several trees. Keep them all accessible.
CREATE INDEX IF NOT EXISTS trees_visitor ON trees(visitor_id);
