-- ADR 0031: news images. The address of the preview image the publisher
-- offers for an echo (its feed's thumbnail or its page's og:image), and its
-- size when known; never the image itself. Null when there is none. And the
-- desk's hide / show of a topic's image, one row per action (invariant 4).
-- Migrations only add. docs/schema.md describes them.
ALTER TABLE echoes ADD COLUMN image_url TEXT;
ALTER TABLE echoes ADD COLUMN image_width INTEGER;
ALTER TABLE echoes ADD COLUMN image_height INTEGER;

CREATE TABLE IF NOT EXISTS image_hides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id TEXT NOT NULL,
  hidden INTEGER NOT NULL,
  editor TEXT NOT NULL,
  at INTEGER NOT NULL,
  CONSTRAINT image_hides_hidden CHECK (hidden IN (0, 1))
);

-- A topic's latest row says whether its image is hidden.
CREATE INDEX IF NOT EXISTS image_hides_topic ON image_hides (topic_id, at);
