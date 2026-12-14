-- ADR 0032: a reader of Traditional Chinese is stored as lang 'zh' with
-- script 'Hant'; null is Simplified (and every other language). The lang
-- CHECK of 0000 stays as it is. Migrations only add.
ALTER TABLE subscribers ADD COLUMN script TEXT;
