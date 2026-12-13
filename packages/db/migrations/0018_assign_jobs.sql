-- #603, ADR 0030: the assign job queue. Migrations only add.
-- docs/schema.md describes it.

-- One job per batch of echoes the assign step hands to the owner's machine.
-- Ids, states and times only: the request (the batch's echo ids, titles and
-- excerpts, and its shortlist) and the answer are blobs under
-- raw/<created_slot>/jobs/<id>/, removed with the raw responses. A new table
-- rather than a wider model_jobs: SQLite cannot widen that table's CHECK on
-- task without copying it.
CREATE TABLE IF NOT EXISTS assign_jobs (
  id TEXT NOT NULL PRIMARY KEY,
  created_slot TEXT NOT NULL,
  prompt_version TEXT,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  answered_at INTEGER,
  model TEXT,
  answer_id TEXT,
  used_slot TEXT,
  CONSTRAINT assign_jobs_status CHECK (status IN ('pending', 'answered', 'failed', 'used', 'rejected', 'expired'))
);

-- The open jobs (the assign step reads them every run, and the runner's poll
-- reads the pending ones), oldest first.
CREATE INDEX IF NOT EXISTS assign_jobs_open ON assign_jobs (created_at)
  WHERE status IN ('pending', 'answered', 'failed');

-- The queue-misses alert reads the jobs of the last day.
CREATE INDEX IF NOT EXISTS assign_jobs_created ON assign_jobs (created_at);
