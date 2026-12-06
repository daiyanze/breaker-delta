-- review_attempts again (#248). It was added to 0006_evidence.sql after
-- 0006 had been applied to the preview database, so that database (and any
-- other that applied 0006 before the edit) never created it: wrangler and the
-- local migrator skip a migration by name. Only adds; a database that has the
-- table keeps it.
CREATE TABLE IF NOT EXISTS review_attempts (
  prediction_id TEXT NOT NULL PRIMARY KEY,
  attempts INTEGER NOT NULL,
  last_attempt_at INTEGER NOT NULL
);
