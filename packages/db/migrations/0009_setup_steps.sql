-- #153: first-run setup. Migrations only add. docs/schema.md describes it.

-- One row per setup step the desk has settled: `summaries` (a provider was
-- saved and tested, or summaries were skipped), `sources` (the groups were
-- confirmed), `scan` (the first scan was asked for) and `finished`. A step with no row is not done yet, so a desk
-- closed midway opens again at the first step without one.
CREATE TABLE IF NOT EXISTS setup_steps (
  step TEXT PRIMARY KEY,
  choice TEXT,
  editor TEXT NOT NULL,
  at INTEGER NOT NULL,
  CONSTRAINT setup_steps_step CHECK (step IN ('summaries', 'sources', 'scan', 'finished'))
);

-- An instance that has already finished a run was set up before setup
-- existed: it never sees the setup page.
INSERT OR IGNORE INTO setup_steps (step, choice, editor, at)
SELECT 'finished', NULL, 'migration', COALESCE(MIN(finished_at), 0)
FROM runs WHERE status = 'done' HAVING COUNT(*) > 0;
