-- #659: the fact gate's second rule. True when a name or figure in the
-- summary's texts is in none of its cited sources (`unsupportedFacts` in
-- @bd/core); the version is then shown as unverified with its own note.
-- Migrations only add. docs/schema.md describes them.
ALTER TABLE summaries ADD COLUMN facts_not_found INTEGER NOT NULL DEFAULT 0;
