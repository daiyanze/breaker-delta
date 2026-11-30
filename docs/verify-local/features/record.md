# Read the track record

**What it is.** `/record` (#130) is the track record page. Today it is the
overview only: the header with the overall score, "Every wave so far" and
"How a verdict is made" (boards 06 to 08). The ledger comes with #131.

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
- `get /zh/record`: "我们说对了吗？", "4 条已确认结论的命中率"; `/ja/record`:
  "当たったか？", "確定した判定 4 件の的中率".
- `get "/ja/record?set=quiet"` (English only): the English page.
  `get /record/`: 404.
- In a browser, light and dark, at 1440, 1024, 960, 768, 390 and 320 wide:
  no horizontal scrollbar. At 1440 the score is at the heading's right and
  the marks run 14 to a row; at 390 the score is under the note, the marks
  run 10 to a row and the rubber stamp is at the right of "How a verdict is
  made". The stamp bobs, and stands still with reduced motion.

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
a test due today or tomorrow, or one past due with no verdict; those are in
`apps/web/src/core/pages/record.test.ts`.
