-- #156: what a hand-written email from the desk says (template, subject and
-- each language's words, as JSON), so a delivery retried by a later run is
-- written from the same words. Null for the editions, which are written from
-- the edition's data when they go out. Never an address. Migrations only add.
ALTER TABLE sends ADD COLUMN content TEXT;
