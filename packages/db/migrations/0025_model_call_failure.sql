-- Why a model call got no answer: on an `error` row of `model_calls`, the
-- judge's failure kind (`http-429`, `http-4xx`, `http-5xx`, `timeout`,
-- `network`, `empty`, `other`) and the HTTP status when the provider sent
-- one. No error text. Null on other rows and on rows written before this.
-- Migrations only add. docs/schema.md describes them.
ALTER TABLE model_calls ADD COLUMN failure TEXT;
ALTER TABLE model_calls ADD COLUMN http_status INTEGER;
