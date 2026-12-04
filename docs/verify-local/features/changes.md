# Read what changed

**What it is.** `/changes` (#134) is the Changes page (boards 11 and 12):
the header "What changed?" with a filter per kind of change, then one band
per run, newest first, its time in the rail with how many changes it
brought, and a row per change: the kind's tag, the topic's headline as the
link to its page, one line of what happened, and the time. Under the runs,
"Show earlier editions" when the read contract has older ones.

**How to reach it.** "Changes" in the masthead, or "Read the N that went
flat" on the front page (`/changes?type=went_flat`). `/zh/changes` and
`/ja/changes` are the same page in Chinese and Japanese (`languages.md`).

**Correct looks like:**

`get` prints the first 2000 characters of the body, which end in the date
strip; the rest is in the file it saves.

- `get /changes` on `busy`: `<h1 class="PageHero-title">What changed?</h1>`;
  the filters "Everything" (`aria-current="page"`), "New waves", "Rising",
  "Summaries", "Corrections", "Withdrawn", "Verdicts", "Went flat", each
  `/changes?type=<change type>`; four bands, `14:00` ("4 changes in this
  edition"), `13:00`, `12:00` and `11:00` ("1 change in this edition");
  nine rows with the tags New wave, Rising fast, Summary updated, Went
  flat, Summary updated, Correction, Withdrawn, Verdict in, New wave, each
  title linking to `/topic/<slug>`; then `<a class="Button"
  href="/changes?before=20261119T0200">Show earlier editions</a>`.
- `get "/changes?type=went_flat"`: one band, `14:00`, one row "Went flat";
  "Went flat" is the current filter; the button keeps the filter,
  `/changes?type=went_flat&amp;before=20261119T0200`.
- `get "/changes?before=20261119T0200"`: no band, "There are no earlier
  changes."
- `get "/changes?set=quiet"`: one band, `14:00`, one "New wave" row, no
  button. `get "/changes?set=fresh"`: no band, "Nothing has changed yet.
  After each scan, what changed shows here.", the filters still there.
- `get /zh/changes`: "有什么变化？", tags 新浪, 快速上升, 摘要更新, 已平息,
  更正, 撤回, 判定出炉, links to `/zh/topic/<slug>`; `get "/ja/changes?type=verdict"`:
  "何が変わった？", one band `12:00`, one row "判定".
- `get "/changes?type=nope"`: the same bands, rows and current filter as
  `/changes` (only the language links keep the query).
- In a browser, light and dark, at 1440, 1024, 960, 768, 390 and 320 wide:
  no horizontal scrollbar. From 1024 up a row is one line: the tag's
  column, then the title with its detail and the time at its right. At
  960 the tag keeps its column width but the title and the time go under
  it together, since the band is too narrow for both. Below 960 the tag
  is on a line of its own and the title and the time share the next.
  Each tag is drawn as the ChangeRow README says: New wave filled red,
  Rising fast an ink frame, Summary updated a grey frame, Correction a red
  frame, Withdrawn a double red frame, Verdict in filled ink, Went flat a
  dashed grey frame.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /changes
bun scripts/verify-local.ts get "/changes?type=went_flat"
bun scripts/verify-local.ts get "/changes?before=20261119T0200"
bun scripts/verify-local.ts get "/changes?set=quiet"
bun scripts/verify-local.ts get "/changes?set=fresh"
bun scripts/verify-local.ts get /zh/changes
bun scripts/verify-local.ts get "/ja/changes?type=verdict"
bun scripts/verify-local.ts down
```

**Edges.** The site only reads. No fixture set has runs before `busy`'s
`nextBefore`, so the earlier page is always empty here; the query it
makes is checked in `apps/web/src/local/changes.test.ts`. On `busy`, three
of the nine rows link to a topic with no page in the fixtures (#162), so
they answer 404: `smart-glasses-teardown`, `state-sues-ai-lab-training-data`
and `decoy-discounts`.
