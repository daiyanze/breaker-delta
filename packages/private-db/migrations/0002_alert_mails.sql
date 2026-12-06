-- #84: the alerts mailed to the owner, one row per alert, so each is mailed
-- once. The key names the alert (`run-failed:<slot>`, `no-run:<last slot>`,
-- `verdict-waiting:<verdict id>`); no address is stored: the owner's comes
-- from the ALERT_EMAIL secret. Migrations only add.
CREATE TABLE IF NOT EXISTS alert_mails (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  sent_at INTEGER NOT NULL
);
