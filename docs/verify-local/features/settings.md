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

## The model chains (#451)

**What it is.** The Settings tab's "Who writes the summaries" says when the
assign (grouping) or summarize chain calls no model: empty, or no provider
in it has its key (Workers AI counts only where the adapter has its
binding; the job queue counts first in summarize). "Use the default model
chains" posts to `/admin/tab/chains` with the tab's `version` and sets both
chains to the defaults of the version running, keeping a leading job queue;
the review chain is left alone and no key is tested. The one-provider form
below it is headed "Use one provider for every task", not setup's step
title. First-run setup shows the same warnings on its second step.

**Correct looks like:**

- On chains stored as `[]` (an instance seeded at M0), the tab says both
  chains are empty; after the action both hold the defaults (`workers-ai`
  first in assign, `gemini` first in summarize), `settings_history` has one
  more row and `desk_audit` a `settings_changed` row naming the two keys.
- The answer is 303 to `/admin?tab=settings&done=chains`, whose notice is
  "The default model chains are set."; from an older `version`, 409 and
  nothing stored.

**Check it** (counts and names only):

```sh
bun scripts/verify-local.ts up
bun scripts/verify-local.ts get "/admin?tab=settings"
SITE=http://127.0.0.1:<site port>
VERSION=<the page's name="version" value>
curl -si -X POST "$SITE/admin/tab/chains" -H "Origin: $SITE" --data "version=$VERSION"
bun scripts/verify-local.ts sql "SELECT json_extract(json,'$.assignProviders[0].name') AS a, json_extract(json,'$.summarizeProviders[0].name') AS s FROM settings"
bun scripts/verify-local.ts sql "SELECT action, json_extract(detail,'$.keys') FROM desk_audit ORDER BY id DESC LIMIT 1"
bun scripts/verify-local.ts down
```

To see the empty-chain warning, store `[]` in both keys of the `settings`
row of the run folder's `data/content.db` first (the harness's `sql` is
read-only). **Edges** are in `apps/pipeline/test/setup.test.ts` ("the
default model chains from the desk") and `apps/web/test/desk-tabs.test.ts`.
