# 0033 Remove predictions, reviews and the track record

Date: 2026-12-15. Status: proposed (agent); the owner accepts it by merging.
Supersedes 0013. Amends 0014 (no `verdict` event is written any more) and
retires invariant 5. Touches no other invariant.

## Goal

The owner judged four features to add little for a reader: the Changes
page, the Echoes page with its "seeking a second source" classifieds, the
track record, and the fading notices. They come off the site, and the code
and data behind them go too. This record covers the track record: the
prediction each wave locked when it formed, the review that judged it 14
days later, the desk's Verdicts tab and the record page. Echoes themselves
stay: waves are built from them.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Delete Changes, the Echoes page, the track record and the fading notices | owner, 2026-12-15 ("这系功能我打算先删除") |
| Remove the pipeline, API, data and code behind them, not only the pages | owner, 2026-12-15, decision card "连数据和代码一起删" |
| Split the work into several PRs, each on its own branch | owner, 2026-12-15, decision card "分成 3 个 PR（新分支）" |
| Retire invariant 5 rather than renumber the invariants | agent's proposal |
| Keep the four tables until a later release drops them | agent's proposal, from the rule that migrations only add |
| Everything else below | agent's proposal |

## Decision

1. **No prediction is registered.** The summarize prompt no longer asks for
   a criterion (`summarize-v4`); the commit step publishes a first summary
   with its `wave_formed` event and nothing else. A `criterion` in an
   answer from a runner still on `summarize-v3` is accepted by the contract
   and dropped, so a queued job answered by an older local runner still
   publishes.
2. **No review runs.** The `review` step, the verification sources, the
   verdict prompt and driver, `decideVerdict` and its helpers in
   `packages/core`, and the desk's Verdicts tab and its actions are
   removed. No `verdict` event is written; the change type stays in the
   contract until the Changes read model goes (a later PR of the same
   removal).
3. **Nothing reads them.** The read contracts lose `Edition.verdicts`,
   `TopicPage.prediction`, the search results' `dueAt`, `SiteMeta`'s
   `reviewWindowDays`, the track record read model and its share card. The
   API drops `/api/v1/record` (404). The emails lose their verdict lines,
   the run report its review statistics and the `verdict-waiting` alert.
4. **Settings.** `reviewWindowDays`, `stubDays`, `overdueGraceDays`,
   `alertVerdictWaitDays`, `reviewProviders`, `reviewsPerRun`,
   `reviewMinEvidence` and `reviewEvidencePerSource` are removed. A stored
   settings row that still holds them reads as before: the schema strips
   unknown keys.
5. **Data.** The `predictions`, `verdicts`, `evidence` and
   `review_attempts` tables stay, with their rows, and nothing writes them.
   Purge and retention keep treating a topic with a prediction as one to
   keep. A later release drops the tables in its own migration, after this
   one has shipped (AGENTS.md: drops take two releases).
6. **Invariant 5 is retired.** AGENTS.md keeps its number, marked retired,
   so the other invariants keep theirs and older records that cite them
   stay right.

## Consequences

- The site says only what it measures: that independent sources agree, and
  how much attention a story has. It no longer says it will check itself
  later. The masthead's tagline, the About page, the landing page's steps,
  the terms page and the docs say so.
- A deployed instance's old predictions and verdicts stay in its database
  until the drop, unread. An operator who wants them can export them before
  that release (`scripts/data-export.ts` still lists the tables).
- An eval result for `summarize-v4` belongs in the PR that ships it.

## Shapes considered

- **Hide the pages, keep the pipeline.** Rejected by the owner: the cost of
  a feature is its code and its model calls, not its page.
- **Drop the tables now.** Not allowed: a release that drops a table its
  previous release still writes breaks a rollback.
