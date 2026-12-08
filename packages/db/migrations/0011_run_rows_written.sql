-- #449: rows written per run. Migrations only add. docs/schema.md describes it.

-- The rows the whole run wrote through its handle, as D1 bills them: its
-- steps and the runner's own records (step rows, leases). NULL when the
-- database cannot tell (local SQLite).
ALTER TABLE runs ADD COLUMN rows_written INTEGER;
