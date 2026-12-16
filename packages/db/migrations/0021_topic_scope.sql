-- #655: the relevance gate. The scope the assign model gave an echo
-- ('pass', 'block' or 'unknown'; null when it was not asked), and the
-- category it gave a new topic (one of the `topicCategories` keys; null when
-- none). An echo with scope 'block' never counts toward forming a wave.
-- Migrations only add. docs/schema.md describes them.
ALTER TABLE echoes ADD COLUMN scope TEXT;
ALTER TABLE topics ADD COLUMN category TEXT;
