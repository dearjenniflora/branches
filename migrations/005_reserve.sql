CREATE TABLE IF NOT EXISTS reserve_groves(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, intro TEXT NOT NULL,
 scope TEXT NOT NULL, secret TEXT NOT NULL, collecting INTEGER NOT NULL DEFAULT 1,
 created INTEGER NOT NULL
);
INSERT OR IGNORE INTO reserve_groves VALUES('forest','','公共森林','','public','',1,0);
CREATE INDEX IF NOT EXISTS grove_user ON reserve_groves(owner,created);
CREATE INDEX IF NOT EXISTS grove_scope ON reserve_groves(scope,created);
CREATE TABLE IF NOT EXISTS reserve_leaves(
 id TEXT PRIMARY KEY, grove TEXT NOT NULL REFERENCES reserve_groves(id) ON DELETE CASCADE,
 writer TEXT NOT NULL, category INTEGER NOT NULL, recipient TEXT NOT NULL, signature TEXT NOT NULL,
 story TEXT NOT NULL, mime TEXT NOT NULL, seconds INTEGER NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS leaf_place ON reserve_leaves(grove,created);
CREATE INDEX IF NOT EXISTS leaf_writer ON reserve_leaves(writer,created);
CREATE INDEX IF NOT EXISTS leaf_time ON reserve_leaves(created);
CREATE TABLE IF NOT EXISTS reserve_tapes(
 leaf TEXT PRIMARY KEY REFERENCES reserve_leaves(id) ON DELETE CASCADE, audio BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS reserve_notes(
 id TEXT PRIMARY KEY, leaf TEXT NOT NULL REFERENCES reserve_leaves(id) ON DELETE CASCADE,
 sender TEXT NOT NULL, note TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0,
 UNIQUE(leaf,sender)
);
CREATE TABLE IF NOT EXISTS reserve_flags(
 kind TEXT NOT NULL, item TEXT NOT NULL, reporter TEXT NOT NULL, created INTEGER NOT NULL,
 PRIMARY KEY(kind,item,reporter)
);
