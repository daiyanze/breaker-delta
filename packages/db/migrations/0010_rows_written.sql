-- #449: rows written per step. Migrations only add. docs/schema.md describes it.

-- The rows a step's attempts wrote, as D1 bills them (every index entry
-- counts as a row). NULL when the database cannot tell (local SQLite).
ALTER TABLE run_steps ADD COLUMN rows_written INTEGER;
