-- #79: the outside evidence the review run fetched for a prediction.
-- Migrations only add. docs/schema.md describes each table.

-- One evidence item: never one of the system's own echoes. A verdict cites
-- these by id (`verdicts.evidence_ids`).
CREATE TABLE IF NOT EXISTS evidence (
  id TEXT NOT NULL PRIMARY KEY,
  prediction_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  publisher TEXT NOT NULL,
  published_at INTEGER,
  detail TEXT,
  fetched_at INTEGER NOT NULL,
  CONSTRAINT evidence_kind CHECK (kind IN ('news', 'pageviews'))
);

CREATE INDEX IF NOT EXISTS evidence_prediction ON evidence (prediction_id);

-- A due prediction the review tried without writing a verdict (every source
-- down, the model failed or its answer was refused): how often, and when last.
CREATE TABLE IF NOT EXISTS review_attempts (
  prediction_id TEXT NOT NULL PRIMARY KEY,
  attempts INTEGER NOT NULL,
  last_attempt_at INTEGER NOT NULL
);
