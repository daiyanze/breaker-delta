-- #675: the attention gate. One row per scoring vote: the content type and
-- the five axes the model gave (0 to 10), the score code computed from them
-- with the slot's `attentionWeights` (0 to 100), the topic's participants
-- when it was scored, and the model that answered. A round is a topic's
-- votes in one slot (one, or two near the threshold); its score is the
-- floor of their mean. Rows are only added (invariant 4).
-- Migrations only add. docs/schema.md describes them.
CREATE TABLE IF NOT EXISTS topic_attention (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id TEXT NOT NULL,
  slot TEXT NOT NULL,
  vote INTEGER NOT NULL,
  participants INTEGER NOT NULL,
  content_type TEXT NOT NULL,
  significance INTEGER NOT NULL,
  novelty INTEGER NOT NULL,
  credibility INTEGER NOT NULL,
  resonance INTEGER NOT NULL,
  actionability INTEGER NOT NULL,
  score INTEGER NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version TEXT,
  at INTEGER NOT NULL,
  CONSTRAINT topic_attention_vote CHECK (vote IN (1, 2)),
  CONSTRAINT topic_attention_score CHECK (score BETWEEN 0 AND 100)
);

-- A topic's latest round: its rows of the highest slot.
CREATE INDEX IF NOT EXISTS topic_attention_topic ON topic_attention (topic_id, slot);
