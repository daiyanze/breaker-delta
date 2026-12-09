-- #453: a slot retried from the desk. Migrations only add. docs/schema.md
-- describes it.

-- How many times the desk retried the slot (the step runner opens a done or
-- failed run again only for this), and the latest retry's time (epoch ms)
-- and editor id. The desk's audit log keeps every retry.
ALTER TABLE runs ADD COLUMN retries INTEGER NOT NULL DEFAULT 0;
ALTER TABLE runs ADD COLUMN retried_at INTEGER;
ALTER TABLE runs ADD COLUMN retried_by TEXT;
