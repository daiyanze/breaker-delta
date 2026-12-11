-- ADR 0029: topics imported from the program before 1.0. Migrations only
-- add. docs/schema.md describes it.

-- "pre-1.0" for an imported topic, null for every topic a run made. An
-- imported topic's state and dates come from the import; assign, compute
-- and rebuild leave it alone.
ALTER TABLE topics ADD COLUMN imported_from TEXT;
