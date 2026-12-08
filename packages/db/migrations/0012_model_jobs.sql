-- #457, ADR 0025: the summarize job queue. Migrations only add.
-- docs/schema.md describes it.

-- One job per wave the summarize step hands to the owner's machine. Ids,
-- states and times only: the request and the answer are blobs under
-- raw/<created_slot>/jobs/<id>/, removed with the raw responses.
CREATE TABLE IF NOT EXISTS model_jobs (
  id TEXT NOT NULL PRIMARY KEY,
  task TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_slot TEXT NOT NULL,
  prompt_version TEXT,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  answered_at INTEGER,
  model TEXT,
  answer_id TEXT,
  used_slot TEXT,
  CONSTRAINT model_jobs_task CHECK (task IN ('summarize')),
  CONSTRAINT model_jobs_status CHECK (status IN ('pending', 'answered', 'failed', 'used', 'rejected', 'expired'))
);

-- At most one open job per wave and task.
CREATE UNIQUE INDEX IF NOT EXISTS model_jobs_open ON model_jobs (topic_id, task)
  WHERE status IN ('pending', 'answered');

-- A wave's jobs, the latest first (the summarize step's lookups).
CREATE INDEX IF NOT EXISTS model_jobs_topic ON model_jobs (topic_id, task, created_at);

-- The pending jobs, oldest first (the runner's poll).
CREATE INDEX IF NOT EXISTS model_jobs_pending ON model_jobs (created_at) WHERE status = 'pending';
