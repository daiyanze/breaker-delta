-- ADR 0021 (#323): a source group's own facts, beside `source_groups`.
-- Migrations only add. docs/schema.md describes each table.

-- What a group is, and when a run found it gone from the source list.
CREATE TABLE IF NOT EXISTS source_facts (
  group_id TEXT NOT NULL PRIMARY KEY,
  category TEXT NOT NULL,
  delisted_at INTEGER,
  CONSTRAINT source_facts_category CHECK (category IN ('lab_blog', 'code_host', 'forum', 'model_hub', 'papers', 'launches', 'government', 'key_accounts', 'press', 'search', 'reference', 'charts'))
);

-- A group's description in one language.
CREATE TABLE IF NOT EXISTS source_texts (
  group_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  description TEXT NOT NULL,
  PRIMARY KEY (group_id, lang)
);

-- The names of a group's members, in the source list's order.
CREATE TABLE IF NOT EXISTS source_members (
  group_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (group_id, position)
);
