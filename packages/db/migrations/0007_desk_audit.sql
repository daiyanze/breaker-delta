-- #74: the desk's audit log. Migrations only add. docs/schema.md describes it.

-- One row per desk action: who, how they signed in, what, and when.
CREATE TABLE IF NOT EXISTS desk_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  editor TEXT NOT NULL,
  method TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT,
  at INTEGER NOT NULL,
  CONSTRAINT desk_audit_method CHECK (method IN ('local', 'password', 'access', 'proxy'))
);
CREATE INDEX IF NOT EXISTS desk_audit_action ON desk_audit (method, action, at);
