# Change the settings in the desk

**What it is.** The desk's Settings tab (#75) at `/admin/settings`, linked
from `/admin`: one form with a field for every key of `SettingsSchema`
(`packages/contracts/src/model.ts`), named by the key, then the change
history. Numbers are number fields, text is a text field, and lists and
objects are JSON. The site reads and writes nothing itself: it asks the
pipeline for the view (`DeskActions.settings`) and sends a change
(`DeskActions.changeSettings`), which validates it as a whole and stores
it, with its `settings_history` row and a `settings_changed` row in
`desk_audit` (the keys only), in one batch. Every step reads the settings
when it runs, so a saved change takes effect from the next run. The drawn
rows of the tab come with #140; the source-group switches with #76.

**How to reach it.** `bun scripts/verify-local.ts get /admin/settings`
asks from this machine, which the default desk method lets in. `get` cannot
send a form: post one with `curl` to the site URL `up` printed, with an
`Origin` equal to that URL (the desk refuses a change from another page)
and the form's hidden `settings-version` field, the version of the
settings the page showed.

**Correct looks like:**

- `GET /admin/settings`: 200, a field per setting with its stored value,
  "Last changed ..." (or "Nothing stored yet" before the first run), and
  "Change history" ("No change since the defaults were stored" at first).
- A valid change: 303 to `/admin/settings?done=saved`, which says "Saved.
  The next run uses the new values."; one more `settings_history` row, one
  `settings_changed` row in `desk_audit`, and the change at the top of the
  history. The values already there: "Nothing changed", no new row.
- An invalid value (under a minimum, text for a number, a blank site name,
  JSON that does not parse): 422, "Nothing was saved", the values as sent,
  and the reason beside each refused one. `settings` and
  `settings_history` are unchanged.
- A change made from a page showing settings that are no longer current
  (another editor saved since it was loaded, or a post with no
  `settings-version`): 409, "the settings changed while you were editing",
  with the values now, and nothing stored. The other editor's change stays.
- The next `tick` after a change uses it, for example a new
  `runIntervalMinutes` gives the slot that interval names.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /admin/settings
SITE=http://127.0.0.1:<site port>
VERSION=$(curl -s "$SITE/admin/settings" | grep -o 'name="settings-version" value="[0-9a-f]*"' | cut -d'"' -f4)
curl -si -X POST "$SITE/admin/settings" -H "Origin: $SITE" \
  --data-urlencode settings-version="$VERSION" \
  --data-urlencode waveThreshold=1   # 422, nothing stored
bun scripts/verify-local.ts sql "SELECT COUNT(*) FROM settings_history"
bun scripts/verify-local.ts down
```

A `curl` post sends only the fields it names; the others keep their
values. **Edges.** The whole flow, a run included, is driven by the
acceptance checks in `acceptance/m4-02-settings/`; the routes by
`apps/web/test/desk-settings.test.ts` and the pipeline side by
`apps/pipeline/test/desk-settings.test.ts`.
