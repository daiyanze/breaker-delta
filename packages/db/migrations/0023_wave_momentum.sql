-- #676: a wave's momentum at each run, the participants that joined it
-- within `momentumHours` after it formed (`newParticipants` in @bd/core).
-- The changes step writes `wave_rising` when it reaches
-- `risingNewParticipants` while the topic's previous point's did not.
-- Null for points written before this migration and for topics not up.
-- Migrations only add. docs/schema.md describes them.
ALTER TABLE wave_points ADD COLUMN new_participants INTEGER;
