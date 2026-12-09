-- #457, ADR 0025: the queue-misses alert reads the jobs of the last day.
-- Migrations only add. docs/schema.md describes it.
CREATE INDEX IF NOT EXISTS model_jobs_created ON model_jobs (created_at);
