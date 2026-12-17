CREATE TABLE IF NOT EXISTS reserve_schools(
 id TEXT PRIMARY KEY, canonical TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
 region TEXT NOT NULL, code TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS reserve_campus(
 leaf TEXT PRIMARY KEY REFERENCES reserve_leaves(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('ask','story')), parent TEXT REFERENCES reserve_leaves(id) ON DELETE SET NULL,
 area INTEGER NOT NULL, place TEXT NOT NULL, campus TEXT NOT NULL, department TEXT NOT NULL,
 school_year TEXT NOT NULL, role TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS campus_parent ON reserve_campus(parent);
CREATE TABLE IF NOT EXISTS reserve_checks(
 leaf TEXT NOT NULL REFERENCES reserve_campus(leaf) ON DELETE CASCADE,
 actor TEXT NOT NULL, verdict TEXT NOT NULL DEFAULT '', thanks INTEGER NOT NULL DEFAULT 0,
 checked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(leaf,actor)
);
