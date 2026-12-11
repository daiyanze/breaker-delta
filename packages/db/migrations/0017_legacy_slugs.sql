-- ADR 0029: the slug an imported topic had on the old site, often with CJK
-- characters, which a v1 slug never has. `/topic/<legacy_slug>` answers 301
-- to the topic's own slug. Null for every topic a run made. Migrations only
-- add. docs/schema.md describes it.
ALTER TABLE topics ADD COLUMN legacy_slug TEXT;
CREATE UNIQUE INDEX topics_legacy_slug ON topics (legacy_slug);
