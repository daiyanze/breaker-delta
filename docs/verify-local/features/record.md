# Read the track record

**What it is.** `/record` (#130, #131) is the track record page (boards 06 to
08): the header with the overall score, "Every wave so far", "The ledger"
with one row per wave, "Overdue", "By summary writer" and "How a verdict is
made".

**How to reach it.** "Track record" in the masthead, or "Open the track
record" on the front page. `/zh/record` and `/ja/record` are the same page
in Chinese and Japanese (`languages.md`).

**Correct looks like:**

`get` prints the first 2000 characters of the body. On `quiet` they reach
the header's note; the rest is in the file it saves.

- `get "/record?set=quiet"`, before any verdict: "Were we right?", the note
  ("14 days later", the `reviewWindowDays` setting), `<p
  class="RecordHero-none">No verdicts yet.</p>`, "2 waves are registered.
  The first test comes due on Nov 26, in 7 days. Until one is confirmed
  there is no hit rate to show." No `%` in `<main>`; two empty marks.
- `get "/record?set=fresh"`, before any wave: "No verdicts yet." and "No
  wave has formed yet, so no test is locked."; "No waves yet. Each one gets
  a mark here when it forms." in the field's place; no `%` in `<main>`.
- `get /record` on `busy`: `<span class="RecordHero-value">50%</span>`, "of 4
  confirmed verdicts held up", "1 hit, 2 partial, 1 miss. A partial counts
  as half."; 23 marks, oldest first, then the legend's six.
- The rows, in the files `get` saved:
  - `busy`: "The ledger" has 22 rows, oldest first, six of them before "Show
    all 22 waves" and the rest in the `<details class="Ledger-more">`. The
    first is stamped "Partial": "A wave since Oct 28", "Due Nov 11",
    "Confirmed Nov 12". The third is revised: stamped "Partial, revised" (#80), "Earlier verdict:" and the
    earlier one in `<s>`, "Revised Nov 18". "Overdue" has the 23rd wave,
    "Export rule draft", "Under review", "The model proposes “hit”. Waiting
    for a person to confirm.", and the ledger does not. "By summary writer":
    "free-primary", "24 summaries, 50% held up", and "paid-fallback", "4
    summaries, 50% held up".
  - `quiet`: two rows, "Due Nov 26" and "Due Dec 3", each "Waiting"; "Nothing
    is due yet. …"; "Every summary records its writer. …".
  - `fresh`: no row; "No wave has formed yet, so no test is locked."
  - `/zh/record`: "台账", "逾期", "按摘要写手"; `/ja/record`: "台帳", "期限超過",
    "要約の書き手別". The tests stay in English, as they were written.
- `get /zh/record`: "我们说对了吗？", "4 条已确认结论的命中率"; `/ja/record`:
  "当たったか？", "確定した判定 4 件の的中率".
- `get "/ja/record?set=quiet"` (English only): the English page.
  `get /record/`: 404.
- In a browser, light and dark, at 1440, 1024, 960, 768, 390 and 320 wide:
  no horizontal scrollbar. At 1440 the score is at the heading's right and
  the marks run 14 to a row; at 390 the score is under the note, the marks
  run 10 to a row and the rubber stamp is at the right of "How a verdict is
  made". The stamp bobs, and stands still with reduced motion. A ledger
  row is three columns at 1440 (stamp, test, dates), has its dates under
  the test at 1024 and 960, and is two lines at 768, 390 and 320: the stamp
  with the dates at its right, then the test.
- "Show all 22 waves" opened with Enter shows all 23 rows of the page and
  reads "Show fewer"; Enter again hides them. The same with JavaScript off.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /record
bun scripts/verify-local.ts get "/record?set=quiet"
bun scripts/verify-local.ts get "/record?set=fresh"
bun scripts/verify-local.ts get /zh/record
bun scripts/verify-local.ts down
```

**Edges.** The site only reads. No fixture set has only undecided verdicts,
or a first due date that is today, tomorrow or past; those are in
`apps/web/src/core/pages/record.test.ts`. None has an undecided verdict that
stands, a test past due inside the grace period, or a writer with no rate
beside one with a rate; those are in `apps/web/src/local/ledger.test.ts`.
