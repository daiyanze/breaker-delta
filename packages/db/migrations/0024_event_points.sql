-- ADR 0038: radar's event model. One row per topic and slot with radar's
-- result for it (`evaluate` in @breakerdelta/radar): the five states
-- (echo, resonance, wave, ebb, closed), the early score, heat and peak
-- heat, when it first became a wave, both lead times, momentum, rising,
-- participants and the revision. Beside `wave_points`, not inside it: in
-- shadow mode radar computes topics v2 gives no point. An echo's row is
-- written only when its revision moved or the slot already has it (#449).
-- Migrations only add. docs/schema.md describes them.
CREATE TABLE IF NOT EXISTS event_points (
  slot TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  state TEXT NOT NULL,
  early REAL NOT NULL,
  heat REAL NOT NULL,
  peak_heat REAL NOT NULL,
  wave_at INTEGER,
  first_seen_at INTEGER NOT NULL,
  lead_hours REAL,
  to_wave_hours REAL,
  momentum INTEGER NOT NULL,
  rising INTEGER NOT NULL,
  participants INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  PRIMARY KEY (slot, topic_id),
  CONSTRAINT event_points_state CHECK (state IN ('echo', 'resonance', 'wave', 'ebb', 'closed'))
) WITHOUT ROWID;

-- A topic's latest point before a slot, and its history.
CREATE INDEX IF NOT EXISTS event_points_topic ON event_points (topic_id, slot);

-- A topic's latest radar state, for the pages' filters. Null until radar
-- has computed it.
ALTER TABLE topics ADD COLUMN event_state TEXT;

-- radar's delivery record: what the morning mail carried, per event and
-- revision, so a digest carries an event again only when it moved
-- (`digest` in @breakerdelta/radar). Rows are only added.
CREATE TABLE IF NOT EXISTS event_deliveries (
  event_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  kind TEXT NOT NULL,
  reason TEXT,
  at INTEGER NOT NULL,
  PRIMARY KEY (event_id, revision, kind, at),
  CONSTRAINT event_deliveries_kind CHECK (kind IN ('alert', 'digest'))
) WITHOUT ROWID;
