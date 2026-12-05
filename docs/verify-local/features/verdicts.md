# Confirm, overrule or revise a verdict in the desk

**What it is.** The desk's Verdicts tab (#80) at `/admin/verdicts`, linked
from `/admin`. "Waiting for the desk" lists each test whose verdict the
review step proposed (#79) and no editor has ruled on: the test, the
proposed outcome and reason, who proposed it, and the evidence the review
found. Its form confirms the proposal as it stands, or overrules it with
the outcome and reason the editor gives. "Confirmed" lists each test with a
confirmed verdict, the earlier rulings struck through, and a form that
revises the last one. Overruling and revising need a reason.

The site writes nothing: it asks the pipeline for the view
(`DeskActions.verdicts`) and sends a ruling (`DeskActions.ruleVerdict`,
`apps/pipeline/src/core/desk-verdicts.ts`). Every ruling adds one
`confirmed` row to `verdicts` and never edits a row (ADR 0013): a revision
names the verdict it revises in `revises`; a first ruling has `revises`
null. The same batch writes a `verdict` event (the change feed) and a
`verdict_confirm`, `verdict_overrule` or `verdict_revise` row in
`desk_audit`.

On the site, a test stays "Under review" until it is confirmed. A revised
verdict's stamp says so ("Partial, revised"; "部分命中 · 已改判";
"部分的中・改訂"), and the earlier ruling stays in `<s>` on the track record
and the topic page. A cached page shows the change within
`siteCacheSeconds`: the desk does not purge the page cache.

**How to reach it.** `bun scripts/verify-local.ts get /admin/verdicts`
asks from this machine, which the default desk method lets in. On a fresh
instance nothing is due yet, so both lists say so ("No verdict is waiting
for the desk.", "No verdict has been confirmed yet."). A test comes due
`reviewWindowDays` after it is registered, and local mode runs on the real
clock. `get` cannot send a form: post one with `curl` to the site URL `up`
printed, with an `Origin` equal to that URL, the hidden `verdict` field and
`action=confirm` or `action=rule` (with `outcome`, `reason` and `lang`).

**Correct looks like:**

- Confirm: 303 to `/admin/verdicts?done=confirmed`; one more `verdicts` row,
  `confirmed`, with the proposal's outcome, reason and writer and the
  editor; the proposal row unchanged; the test moves to "Confirmed".
- Overrule or revise with a reason: 303 to `?done=ruled`; one more row
  with the editor's outcome and reason.
- No reason: 422, "overruling or revising needs a reason", the form again
  with what was typed; nothing stored.
- A verdict ruled on since the page was loaded (another editor, an older
  tab, or an earlier verdict that a revision already replaced): 409,
  nothing stored.

**Check it:**

```sh
bun scripts/verify-local.ts up
bun scripts/verify-local.ts get /admin/verdicts
bun scripts/verify-local.ts sql "SELECT id, status, outcome, revises, editor FROM verdicts"
bun scripts/verify-local.ts down
```

**Edges.** The whole flow on `bun run local`, with a due test and a
proposal seeded, is driven by the acceptance checks in
`acceptance/m4-07-verdict-confirm/`; the routes by
`apps/web/test/desk-verdicts.test.ts` and the pipeline side by
`apps/pipeline/test/desk-verdicts.test.ts`.
