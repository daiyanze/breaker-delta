-- #81: a random key per subscriber that the subscriber's token (the
-- preferences and unsubscribe links) is signed over (ADR 0012: tokens live
-- in the private database). Replacing one row's key revokes that
-- subscriber's links only. '' until the pipeline sets it: on the row's
-- creation, or for an older row on first use. Migrations only add.
ALTER TABLE subscribers ADD COLUMN token_key TEXT NOT NULL DEFAULT '';
