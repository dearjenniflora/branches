-- Existing rows keep complete_day=0 even when the browser returns today.
ALTER TABLE activity_daily ADD COLUMN complete_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activity_daily ADD COLUMN first_at TEXT;
ALTER TABLE activity_daily ADD COLUMN last_at TEXT;
ALTER TABLE activity_daily ADD COLUMN environment TEXT;
ALTER TABLE activity_daily ADD COLUMN landing_views INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activity_daily ADD COLUMN owner_views INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activity_daily ADD COLUMN lights_views INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activity_daily ADD COLUMN guest_views INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activity_daily ADD COLUMN qr_views INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activity_daily ADD COLUMN other_views INTEGER NOT NULL DEFAULT 0;
CREATE INDEX activity_by_visitor ON activity_daily(visitor_id, day);
