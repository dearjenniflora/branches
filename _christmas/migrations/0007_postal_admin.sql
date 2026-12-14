-- Intentionally separate from customer accounts and the voucher administrator.
CREATE TABLE postal_admin (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  verifier TEXT NOT NULL CHECK (length(verifier) = 64)
);
