-- ADR 0029: topics imported from the program before 1.0. Migrations only
-- add. docs/schema.md describes it.

-- "pre-1.0" for an imported topic, null for every topic a run made. An
-- imported topic's state and dates come from the import; assign, compute
-- and rebuild leave it alone.
ALTER TABLE topics ADD COLUMN imported_from TEXT;

-- The slug an imported topic had on the old site, often with CJK
-- characters, which a v1 slug never has. `/topic/<legacy_slug>` answers 301
-- to the topic's own slug. Null for every topic a run made.
ALTER TABLE topics ADD COLUMN legacy_slug TEXT;
CREATE UNIQUE INDEX topics_legacy_slug ON topics (legacy_slug);
