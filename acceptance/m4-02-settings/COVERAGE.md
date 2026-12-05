# Coverage of m4-02-settings

- not covered: Edit all settings. The checks edit only `runIntervalMinutes` and `waveThreshold` (plus, for refusals, `heightScale`, `siteName`, `timeZone`, `mailSendTime` and `summariesPerRun` when the form has them); they do not check that every key in `SettingsSchema` has a field.
- not covered: show validation errors. Check 2 proves an invalid value is not stored and the page keeps the old value, not that the editor sees an error message next to the field.
- not covered: show change history. Check 1 sees one new `settings_history` row per saved change, not a history the editor can read on the page.
- not verified: A change takes effect from the next run. Check 1 proves it for the run interval only (the next run runs in the slot the saved interval gives) on local mode; it does not watch a setting that changes what a run computes, nor the Cloudflare adapter.
- not verified: This is the Settings tab of the desk (#140). The checks find the Settings form anywhere under /admin by its field names; they do not check that it sits behind a tab named Settings.
- not covered: It also holds the source-group switches (#76) and the analytics switches (#155).
- not covered: Mail delivery settings are in the Mail tab (#156).
- not covered: Keys and credentials are not settings and are never stored in the settings table (#42).
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.
