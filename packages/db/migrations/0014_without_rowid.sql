-- #449, scope item 4: echo_metrics and wave_points become WITHOUT ROWID
-- tables. Both have a composite text primary key, so a rowid table stores
-- each row twice, once in the table and once in the key's autoindex, and D1
-- bills both as rows written. Without a rowid the key is the table: one row
-- written less for every heat row, and for every wave point.
--
-- SQLite cannot change a table's storage in place, so each table is copied:
-- created under a new name, filled, the old one dropped, the new one renamed.
-- Same columns, constraints and index as before, so code before and after
-- this migration reads and writes both the same way. No code reads their
-- rowid, and no key, trigger or view refers to them.
--
-- The copy writes each existing row once (and wave_points_topic once per
-- point): check the row counts against the day's D1 allowance before applying.

CREATE TABLE echo_metrics_wr (
  echo_id TEXT NOT NULL,
  slot TEXT NOT NULL,
  heat REAL NOT NULL DEFAULT 0,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (echo_id, slot)
) WITHOUT ROWID;

INSERT INTO echo_metrics_wr (echo_id, slot, heat, seen_at)
  SELECT echo_id, slot, heat, seen_at FROM echo_metrics;

DROP TABLE echo_metrics;

ALTER TABLE echo_metrics_wr RENAME TO echo_metrics;

CREATE TABLE wave_points_wr (
  slot TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  state TEXT NOT NULL,
  height REAL NOT NULL,
  rank INTEGER,
  source_count INTEGER NOT NULL,
  echo_count INTEGER NOT NULL,
  PRIMARY KEY (slot, topic_id),
  CONSTRAINT wave_points_state CHECK (state IN ('echo', 'up', 'flat'))
) WITHOUT ROWID;

INSERT INTO wave_points_wr (slot, topic_id, state, height, rank, source_count, echo_count)
  SELECT slot, topic_id, state, height, rank, source_count, echo_count FROM wave_points;

DROP TABLE wave_points;

ALTER TABLE wave_points_wr RENAME TO wave_points;

CREATE INDEX IF NOT EXISTS wave_points_topic ON wave_points (topic_id, slot);
