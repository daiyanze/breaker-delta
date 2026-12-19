# Content database schema

The tables of the content database, one section per table. The drizzle
definitions are in `packages/db/src/schema.ts`, the SQL in
`packages/db/migrations`; `apps/pipeline/test/schema.test.ts` fails when the
two differ. Only `apps/pipeline` writes these tables (invariant 7).

**Who decided it.** Issue #17 asks for the schema to match "the design
document", which is not in the repository. On 2026-11-23 the owner chose to
derive the tables from the ADRs, the read and desk contracts and the M1 to M4
issues. Every M1 table and column below is therefore the agent's proposal
(#17), for the owner to review in the PR; the M0 tables are from #171 and
earlier and unchanged.

Conventions: times are epoch milliseconds; ids are text made by the pipeline
(the two audit tables count up); a slot is the run id from `slotId` in
`@bd/core`. There are no foreign keys: D1 enforces them and local SQLite does
not by default, and both runtimes must behave the same. Enum columns carry
a named CHECK with the same values drizzle types them with. JSON columns hold ids,
numbers and short codes, never fetched text.

## Derived, not stored

These read-model fields are computed from the tables, so no column holds
them: a topic's current height and rank (its latest `wave_points` row), its
source headline (its first echo's title), its model headline (the latest
published summary's title), an echo's origin or pickup role (whether its
group was the topic's first), and a clipping's "merged from" (the
`topic_edits` row that moved it).

## M0 tables

`settings`, `settings_history`, `source_groups`, `runs`, `run_steps`,
`scan_results`: see the comments in `schema.ts`.

A slot runs once: a tick never starts a done or failed run again. The
desk's "Retry this slot" (#453, ADR 0018 amendment) is the one exception:
the desk sets `runs.retried_at` on the latest run, and the next tick runs
the retry (`continueRetry`) without changing the run's status. A retry is
pending while `retried_at` is later than `finished_at`; a step counts as done
in it when its `run_steps` row finished at or after `retried_at` (or it is
`sources`). `runs.retries` counts the retries, and `retried_at` and
`retried_by` (an editor id, blanked in the public export) are the latest
one's; `desk_audit` (`retry_slot`) keeps every one.

The select step (#33) reads the `waiting` list from the latest earlier
slot whose `select` row in `run_steps` finished; a failed row is skipped.
Those waves go first in its order.

`run_steps.rows_written` (#449) is the rows a step's attempts wrote, as D1
bills them: every index entry a statement writes counts as a row.
`runs.rows_written` is the whole run's, the runner's own records (step
rows, leases) included; for a run that resumed, only the invocation that
finished it counts, so it can be below the sum of its steps. Both are null on local SQLite, which cannot tell,
and for runs from before they existed. Neither counts a write D1 reports no
count for (`RETURNING`, through `raw()`: opening and claiming the run), the
run's final status update, the desk's writes or the private database, so
D1's dashboard is the bill. The run report (`/__report`) sums the runs'
per day and the steps' per step.

`scan_results` gets one row per fetch group the scan step tried in a slot
(#26): `ok` is false when the group is missing. A group that was not due,
was switched off at the desk (`source_groups.enabled`, #76), or has no
adapter yet, gets no row. A group with a `source_groups` row is due by that
row's `min_interval_minutes`; a group with none yet, by the list's. The step reads a group's last good
scan from here to decide whether it is due. Its raw responses are a blob,
`raw/<slot>/<group id>.json` (`apps/pipeline/src/core/scan.ts`). The site's
sources queries (#57, `packages/queries/src/sources.ts`) read each group's
good and missed scans through the index on `(group_id, ok, slot)`.

`source_groups` has two writers, by column (ADR 0021, section 2). The
pipeline's `sources` step, the first of a run, calls `syncSources` (#325,
`apps/pipeline/src/core/sources.ts`); the desk's is `setSourceGroup`
(`apps/pipeline/src/core/desk.ts`, #76). The scan step reads both desk
columns.

| Columns | Written by |
| --- | --- |
| which rows there are, `id`, `name`, `layer` | `syncSources` (#325), from the pipeline's source list: `layer` is 1 for `first_hand` and 2 for `relaying`; it writes no row of layer 3 |
| `enabled`, `min_interval_minutes` | the desk (#76, #153), by UPDATE. `syncSources` sets them once, on the row it inserts (`enabled` true and the list's interval), and never after |

The next three tables hold the facts of a group that the site shows and
`source_groups` has no column for. The three tables are the owner's
choice over columns on it (2026-12-01, ADR 0021, "Answers"); their names and
columns are the agent's proposal. `syncSources` (#325), called by the
`sources` step, is their only writer: it writes the difference between the
list and the rows, and nothing when there is none. Nothing reads them yet:
the site's `ctx.sources()` (#326) is to be their reader.

## source_facts

What a source group is; key `group_id`, the id in `source_groups`.
`category` is one of `SourceCategorySchema` in `@bd/contracts`. `delisted_at`
is when a run found the group gone from the source list, and null while the
list has it; the group keeps its row, texts and members. Its role is
`source_groups.layer`.

## source_texts

A source group's `description` in one language, as the source list words it;
key `(group_id, lang)`. `lang` has no CHECK, as in `summary_texts`, so a new
language needs no migration.

## source_members

The name of each member of a bundle group, in the source list's order; key
`(group_id, position)`, from 0. A group the list gives no `members` has no
rows here: its one member is itself, named by `source_groups.name`, so a
rename writes one row. Its member count is the number of its rows, or 1
when it has none.

## echoes

One item on one source, identified by its normalised URL (`url` is unique).
`title` and `excerpt` are the source's own text; `lang` is its BCP 47
language, `und` until known. `first_slot` is the run that found it.
`topic_id` is null until assign places it, so an echo whose assignment
failed is picked up again next run (#32).
Ingest (#27) creates echoes: `id` is `e` and the first 24 hex digits of the
SHA-256 of `url`, so one URL always gets the same id, and the echo belongs to
the group that first listed the URL.
Retention (#38) removes an echo, with its `echo_metrics` rows, once no
sighting of it has been recorded for `echoRetentionDays`, unless its topic
was ever a wave, a summary cites it, or a topic edit names it
(`apps/pipeline/src/core/retention.ts`). Ingest records a sighting only when
the group that owns the echo lists it and its title passes the keyword
filters. An echo another group still lists is removed, and the next ingest
creates it again under whichever group lists it first. Nothing else is
removed with it. Since #459 retention also removes a topic that never
became a wave once it has no echo left and was created before that cutoff,
with its `wave_points` and `topic_aliases`, unless a summary, event,
prediction or topic edit names it or another topic was merged into it
(`apps/pipeline/src/core/purge.ts`); and it trims `runs`, `run_steps`,
`scan_results` and `model_calls` after `runLogRetentionDays`, keeping what
readers still need (`docs/settings.md`).
The desk deletes topics an editor picks the same way (#460,
`apps/pipeline/src/core/desk-delete.ts`): a deletable topic, a wave that
formed with no summary included, goes with its echoes, `echo_metrics`,
`wave_points`, `topic_aliases`, its `wave_rising` / `went_flat` events and
its `model_jobs` rows (none of them `used`: a used job means a summary).

Since migration 0019 (ADR 0031) an echo may carry `image_url`,
`image_width` and `image_height`: the address of the preview image its
publisher offers (its feed's thumbnail or its page's `og:image`), found and
checked by code, and its size when known. Never the image itself, which the
site hotlinks. All null when there is none or `newsImages` is off.

Since migration 0021 (#655) an echo has `scope`: the assign model's
verdict on whether it is within the site's scope, `pass`, `block` (plainly
unrelated) or `unknown`; null when it was assigned before `assign-v2` or
the model gave none. A `block` echo stays with its topic but never counts
toward forming a wave (`inScope` in `@bd/core`), so a topic made only of
them stays an echo topic, on no public page.

## echo_metrics

The heat a source reported for an echo at one run; key `(echo_id, slot)`,
a `WITHOUT ROWID` table, so the key is the table and D1 bills one row written
per heat row, not two (#449, migration `0014`). Ingest adds a row for a known echo instead of a new echo (#27). Since #449 a
known echo gets a row only when its heat differs from its latest row from an
earlier slot, or that row was seen half a day or more before: readers take the
latest row at or before a slot, so a run with no row has the heat of the one
before. Retention reads the latest `seen_at` as the last sighting, so it can
be up to half a day behind.

## topics

A set of echoes. `slug` is unique and stable. `name` is the assign model's
proposal, used for the shortlist and never shown. `state` is `echo` (not a
wave yet), `up` or `flat`, the same words as the read contracts and ADR 0014;
`formed_at` and `went_flat_at` are set by the compute step (#29,
`nextTopicStatus` in `@bd/core`): a topic is `up` once its echoes, those with
`scope` `block`, from a `signal` group (`groupRoles`) or stale
(`staleHours`) left out (#655), come from `waveThreshold` participants (unless all its echoes are older than `calmAfterDays`:
the step does not look at it then) and never an echo again; it goes `flat` when its latest
echo (or its forming, if later) is `calmAfterDays` old, and back `up` when its
latest echo is inside `calmAfterDays` again (a newer echo, or a longer
`calmAfterDays`), which clears `went_flat_at`. A merged topic keeps
its row with `merged_into` and `merged_at`, so its slug redirects (#77).

`imported_from` is `pre-1.0` for a topic imported from the program before
1.0 (ADR 0029) and null for every topic a run made. An imported topic's
state and dates come from the import: assign never shortlists it,
compute and rebuild leave it alone, and the desk refuses to merge, split
or reassign echoes into or out of it (a rename is allowed: the name is
not shown). `legacy_slug` is the slug the topic had on the old site, often
with CJK characters, which a v1 slug never has (unique when set);
`/topic/<legacy_slug>` answers 301 to the topic's own `slug`.

`category` (migration 0021, #655) is the key from `topicCategories` the
assign model gave the topic when it created it; null when it gave none or
one not in the list. It is set once. The read contracts carry it on a ranking
row (`RankRow.category`), and the latest front page groups its waves by it.

## topic_aliases

Other names a topic is known by, for the assign shortlist (#32).

## image_hides

The desk's hide and show of a topic's image (ADR 0031, section 6), one row
per action: `hidden` 1 hides, 0 shows again, `editor` is the desk editor's
id. Rows are never edited (invariant 4); a topic's latest row decides.
`image_hides_topic` serves that read. Migration 0019.

## topic_attention

The attention gate's votes (#675, v2 algorithm #679, ADR 0035), one row per
call of the attend step: `topic_id`, the run's `slot`, `vote` (1, or 2 for
the second vote of a first score within `attentionBand` of the
threshold), the topic's forming `participants` when it was scored, the
`content_type` the model gave (one of seven, `ContentTypeSchema`), the five
axes it gave, 0 to 10 each (`significance`, `novelty`, `credibility`,
`resonance`, `actionability`), the `score` code computed from them with
that run's `attentionWeights` (0 to 100), and the `provider`, `model` and
`prompt_version` that answered. A round is a topic's rows of one slot; its
score is the floor of their mean (`roundScore`). The compute step reads a
topic's latest round at or before its slot (`latestAttention`), so a
rebuild of an old slot reads the round that slot had. Rows are never
edited (invariant 4). No text: the data export publishes it. Migration
0022.

## topic_edits

The audit trail of topic corrections: `merge`, `split`, `rename`,
`reassign` (#77). A merge or a split writes one row per echo it moves.
`editor` is the desk editor's id or `pipeline`.
The desk's corrections (`apps/pipeline/src/core/topic-corrections.ts`)
write these rows in the batch that makes the change, with a `desk_audit`
row. A merge: `topic_id` the survivor, `other_topic_id` the topic merged
away, one row per echo (one with no echo when it held none); the survivor's
`formed_at` becomes the earlier of the two (owner's rule, 2026-11-20). A
split: `topic_id` the topic left in place, `other_topic_id` the new one. A
reassign: `other_topic_id` the echo's topic before (null when it had none).
A rename: no echo; `detail` holds the old and new name, and the old name
becomes a `topic_aliases` row. After a merge, split or reassign the compute
step runs again for the latest slot whose compute finished, so that run's
`wave_points` and the topics' states match the echoes as they are now; a
merge first drops the merged-away topic's point of that slot.

## desk_audit

The desk's audit log (#74, ADR 0011): one row per desk action, written by
the pipeline in the same call that does it (`apps/pipeline/src/core/desk.ts`).
`editor` is the id the sign-in method gives (an email, a proxy's user,
`this-machine`, or `password` for the shared password), `method` one of
`local`, `password`, `access`, `proxy`. `action` is open: `sign_in`,
`sign_in_failed`, `sign_in_paused`, `sign_in_refused`, `sign_out` and
`settings_changed` (#75; its detail lists the keys changed, written in the
batch that stores the change), `source_group` (#76: detail `groupId` and
the fields changed, `enabled` and/or `minIntervalMinutes`),
`verdict_confirm`, `verdict_overrule` and `verdict_revise` (#80: detail the
new verdict's id, the verdict it rules on, the prediction and the outcome),
and `topic_merge`, `topic_split`, `topic_rename`, `topic_reassign` (#77:
detail the topic and echo ids; `topic_edits` holds the rest), and
`summary_withdraw`, `summary_correct` (#78: detail the correction, summary
and topic ids and the languages of its notes), and first-run setup's
`setup_key_test` (#153: the preset, whether it worked and why not; never the
key), `setup_summaries` (the preset or `none`), `setup_sources` (the groups
on, and those changed) and `setup_scan` so far; each desk
tab adds its own. `detail` is JSON with ids only, never a
password. Password sign-in reads its failures back from here: the fifth
failure within 15 minutes since the last success or pause writes a
`sign_in_paused` row whose detail holds `until`.

## wave_points

A topic's `state`, `height`, `rank` (null when not up), source count and
echo count at one run, computed by `@bd/core` at the slot's start; key
`(slot, topic_id)`, a `WITHOUT ROWID` table (#449, migration `0014`): a
point costs two rows written, itself and `wave_points_topic`, not three. The compute step (#29) computes each topic not
merged away that is up, has an echo first seen in the last
`calmAfterDays`, or already has a point in that slot; a flat wave's last
point is the one that turned it flat. Every up or flat result is written.
An echo result is written only when it is the topic's first point, its
source or echo count differs from the topic's latest earlier point, or the
topic already has a point in that slot (#449). A desk correction's
recount computes the topics it changed whatever else holds, so a topic's
latest point always has its current counts, and an up topic has a point at every run it
was up. The history chart, the newsstand's editions and the 24-hour change
read up and flat points (ADR 0015).
`new_participants` (#676, migration 0023) is an up wave's momentum: its
participants that joined within `momentumHours` after it formed
(`newParticipants` in `@bd/core`); null for echo and flat points and for
points written before 0023. The changes step reads it for `wave_rising`.

## event_points

radar's result for a topic at one slot (ADR 0038, migration 0024): what
`evaluate` in `@breakerdelta/radar` returned, through the compute step
(`apps/pipeline/src/core/events.ts`). One topic is one radar event.
`state` is one of radar's five (echo, resonance, wave, ebb, closed);
`early` the early score (0 to 100), `heat` and `peak_heat` radar's heat,
`wave_at` when it first became a wave, `first_seen_at` its first forming
participant's sighting, `lead_hours` to the first mainstream outlet,
`to_wave_hours` to the wave, `momentum` and `rising` radar's, and
`revision` radar's revision (`nextRevision`). `WITHOUT ROWID`. A row for
every topic in resonance, wave, ebb or closed; an echo's only when its
revision or peak heat moved or the slot already has it (#449). The next
slot reads a topic's latest row before it as radar's previous result.
`topics.event_state` is its latest state. Under `waveAlgorithm: v2` (shadow
mode) nothing else reads it yet.

## event_deliveries

radar's delivery record (ADR 0038, migration 0024): what the morning mail
carried, per event (topic id) and revision, so a digest carries an event
again only when its revision moved. Rows are only added. Not the private
database's `deliveries`, which records mail to readers.

`scripts/d1-writes.ts` runs the pipeline over the fixture sources on a D1
database in the Workers runtime and prints the rows written per step.

Indexes on the hot tables (#449, scope item 5): every one is used. Each of
`echoes_topic`, `echoes_group`, `echoes_seen`, `wave_points_topic`,
`scan_results_slot`, `scan_results_group_ok`, `topics_state`, `events_slot`
and `model_calls_slot` is in the query plan of statements the pipeline, the
query layer and the desk run (a query plan of every statement the test suite
sent); `events_*_once` and `summaries_version` hold uniqueness. None was
dropped.

## summaries

One summary attempt. `status` is `published` or `discarded` (it failed
validation, #34; the topic page then says `failed_checks`). A published row
has a `version` unique per topic and is never edited (invariant 4); a
discarded one has none (a CHECK holds both). `reason` is `formed`, `new_echoes` or `rewrite`,
worded per language by the site. `writer` is the provider name from
settings; `model` is that provider's model and `prompt_version` the
version of the summarize prompt it was sent (ADR 0005, #48), so a summary
can be traced to its origin. Both are null on rows written before #48, and
`prompt_version` is null for a writer with no prompt version (the fake
model); the shipped summarize prompt is `summarize-v4` (#44, ADR 0033). The commit step copies all three from the draft, for discarded rows
too. `unverified` is the fact gate's label (ADR 0006, #47), set by the
commit step from `isUnverified` in `@bd/core`: the version's risk flags
name a person or company together with an appointment or dismissal, a
lawsuit, or an accident or casualty, and fewer than
`factGateFirstHandSources` fetch groups of tier `first_hand` are among its
evidence echoes. Both readings were confirmed by the owner on 2026-11-26
(`docs/settings.md`, `factGateFirstHandSources`). The model never sets it; the site's wording for it is
`UNVERIFIED_WORDING` in `@bd/contracts`;
`facts_not_found` (#659) is set by the commit step when a name or figure in
the version's texts is in none of its cited echoes' titles, excerpts or the
pages enrich read for them in that slot (`unsupportedFacts` in
`@bd/core`); the read layer then gives the version both `unverified` and
`facts_not_found`, and the site says the second reason. What was missing
is not stored (it is model text).
`source_text_read` is false when enrich could not fetch the sources (#45).
`risk_flags` is the model's flags as JSON.
The select step (#33, `apps/pipeline/src/core/select.ts`) reads this table
to pick the waves due a summary: `formed` when a wave has no published row,
`new_echoes` when enough echoes are newer than its latest published row's
`slot`. No step writes `rewrite` yet.
The commit step (#34, `apps/pipeline/src/core/commit.ts`) writes it: a
published row gets the topic's next `version`, its texts and its evidence
in one batch; a draft the validate step refused (an echo id it was not
given, a missing language, an address
the echoes do not have, markup or a link such as `<a>`, `[x](...)` or
`javascript:`) gets a discarded row and nothing else. An answer with a key
outside the contract never becomes a draft: the chain checks it against the
same strict `SummarizeResultSchema`, so once its one repair also fails, the
summarize step records the wave under `failed`, and no draft and no row are
written; the wave is tried again next run (#46). A row's id
comes from its slot and topic, so a retried commit writes nothing twice.
`source_text_read` is true when the enrich step (#45,
`apps/pipeline/src/core/enrich.ts`) read at least one of the wave's
evidence pages and summarize gave it to the model; false when every fetch
failed, the run's page budget was spent, `enrichPagesPerTopic` is 0, or the
draft predates enrich. A first summary (version 1) left without pages by
the page budget waits instead, and is false only once the wave formed
`firstSummaryWaitHours` or more before its slot (#663). The
model's drafts are blobs, `raw/<slot>/summarize/<topic id>.json`, and
enrich's page texts are `raw/<slot>/enrich/<topic id>.json`, both removed
with the scan's raw responses after `rawRetentionDays`; the steps pass
topic ids only.

## summary_texts

A summary's `title` and `body` in one language; key `(summary_id, lang)`.
The model writes the `zh-Hant` row, in Taiwan's wording, when the languages
setting has `zh-Hant`; a summary written without it gets one converted from
the `zh` row with `@bd/zh-hant`, in the same write or by the `traditional`
step for a row written before (ADR 0032).

## summary_evidence

The echoes a summary cites, by id (invariant 2); key `(summary_id, echo_id)`.

## events

The change feed, seven types (ADR 0014). Partial unique indexes make the
pipeline's writes idempotent: a topic has one `wave_formed` event, one
`wave_rising` or `went_flat` event per run, and one `summary_updated` event
per summary. `corrected`, `withdrawn` and `verdict` come from the desk and
may repeat. A flat wave can rise and go flat again (#29), so the index
allows one `went_flat` per run, not one per topic.
The changes step (#30, `apps/pipeline/src/core/changes.ts`) writes
`wave_rising` and `went_flat` from `wave_points`, dated at the slot's start:
`went_flat` when a topic's point is `flat` after an `up` one, `wave_rising`
when its 24-hour change crosses `risingPercent24h` (`detail` is
`{ from, to, percent }`). `wave_formed` is the commit step's (#34), in
the batch of the first summary.
`summary_id`, `verdict_id` and `correction_id` point at the row
the event is about; `detail` is JSON written by code.
Since ADR 0034 the site has no list of changes: it reads the
`wave_formed` events for its Atom feed (`wavesFormed` in the read
contracts) and `went_flat` for a topic page's date. The pipeline still
writes every type.

## predictions

**No longer written (ADR 0033).** Predictions, verdicts and the review
step were removed; the table stays, with the rows already in it, until a
later release drops it (migrations only add). Purge and retention still
keep it in mind. What follows is how it was written.

The review criterion: one per topic, written in the same batch as the wave
forming, with the SHA-256 of its text (invariant 5, #34). For invariant 5,
the wave forming is recorded by that batch: the first summary, its
`wave_formed` event and the prediction, written together by the commit step
(#34). The compute step sets `topics.state` and `formed_at` earlier, so the
board shows a wave whose summary is still queued (owner's decision,
2026-11-24, #237). `summary_id` is the
first summary, which proposed it. Never edited; it stays when its summary is
withdrawn (ADR 0006). A topic merged into another keeps its prediction row;
the survivor's page shows the earliest registered among its own and those
of the topics merged into it (#77, owner's rule of 2026-11-20).
`lang` is the first of the languages the summary was asked to write. The
summarize prompt (`summarize-v3`, #44) asked for the criterion in that
language; nothing checks that the model did.
`registered_at` is the slot's start and
`due_at` is `reviewWindowDays` later. The commit step never writes a version 1
without this row: both, and the `wave_formed` event, are one batch.

## verdicts

**No longer written (ADR 0033).** Predictions, verdicts and the review
step were removed; the table stays, with the rows already in it, until a
later release drops it (migrations only add). Purge and retention still
keep it in mind. What follows is how it was written.

Only added (ADR 0013). `status` is `proposed` (by the model, with `writer`)
or `confirmed` (by a desk `editor`). A revision is a new row whose `revises`
names the earlier one. `evidence_ids` is the outside evidence it cites as
JSON: ids of `evidence` rows. The review step (#79,
`apps/pipeline/src/core/review.ts`) writes the first, `proposed` row of a
due prediction, in one batch with its evidence; `writer` is null when code
decided it without asking the model (too little evidence). Its id is
`v` and 24 hex digits of the SHA-256 of the prediction id.
The desk's Verdicts tab (#80, `apps/pipeline/src/core/desk-verdicts.ts`)
adds every `confirmed` row and edits none: confirming copies the proposal's
outcome, reason, language, evidence and writer; overruling stores the
editor's outcome and reason with no writer and no evidence ids. Either is
the test's first confirmed row, `revises` null, id `v` and 24 hex digits of
the SHA-256 of the prediction id and `\nconfirmed`. A revision of the last
confirmed row names it in `revises`, id from its id and `\nrevised`. Each is
written only while what it rules on has not been ruled on, in one batch
with its `verdict` event and its `desk_audit` row. The proposed row stays.

## evidence

**No longer written (ADR 0033).** Predictions, verdicts and the review
step were removed; the table stays, with the rows already in it, until a
later release drops it (migrations only add). Purge and retention still
keep it in mind. What follows is how it was written.

Outside evidence the review step fetched for one prediction (#79), from the
verification adapters (`apps/pipeline/src/sources/verification/`). Never one
of the system's own echoes: an item whose normalised URL is an echo's is
left out before it is stored (`withoutOwnEchoes` in `packages/core`).
`source_id` is the adapter's, `kind` is `news` or `pageviews`. `url` is
normalised; `title` and `publisher` as fetched (pageviews: the article's
title and `Wikipedia`); `published_at` is the item's date when the source
gave one. `detail` is JSON written by code: for pageviews `{ views, days }`
over the review window. The id is `ev` and 24 hex digits of the SHA-256 of
the prediction id and the URL. Only added; nothing removes these rows yet.
An aggregator's result is matched by title too: a news item whose title, as
listed or without its " - Outlet" suffix, is the title of the topic's own
echoes (or of an echo at its URL) is left out, since Google News links an
article under its own URL.

## review_attempts

**No longer written (ADR 0033).** Predictions, verdicts and the review
step were removed; the table stays, with the rows already in it, until a
later release drops it (migrations only add). Purge and retention still
keep it in mind. What follows is how it was written.

A due prediction the review step tried without writing a verdict (#79):
every source down, the model call failed, or its answer's reason named an
address or held markup. `attempts` counts them, `last_attempt_at` is the
latest. The step takes predictions never tried first, then the least
recently tried, so these do not hold the others back. The row stays when a
verdict is written later.

## corrections

A correction or a withdrawal of one summary version (ADR 0006, #78).
The desk adds them (`apps/pipeline/src/core/summary-corrections.ts`) to
any published version, the latest or an earlier one, and edits no summary
and no prediction: a withdrawn summary's prediction stays. Each row is
written in one batch with its `correction_texts`, its `withdrawn` or
`corrected` event (`summary_id` and `correction_id` set) and a `desk_audit`
row, and only while the version is not withdrawn: a version has at most one
withdrawal, and a withdrawn version takes no correction. Ids are `w`
(withdrawal) or `c` (correction) and 24 random hex digits, fresh per call,
so the action knows whether its own row was written. Corrections
may repeat. The action then purges the site's cached pages for the topic
through the `SiteCache` port.

## correction_texts

A correction's note to readers in one language; key `(correction_id, lang)`.
A `zh-Hant` note the editor did not write is converted from the `zh` one, as
for `summary_texts`.

## model_calls

One HTTP call a model step (assign or summarize) made in a run (#48): `slot`,
(the attend step's calls, #675, are recorded under `assign`, whose chain
they use; their `prompt_version` is `attend-v1`)
`task`, the `provider` name from settings, its `model`, the
`prompt_version` (null while unversioned), and `outcome`: `ok` (a valid
answer), `invalid` (an answer that failed the contract, repaired or not) or
`error` (no answer: transport, HTTP or empty completion). `fallback` is true
when an earlier provider of the same chain call had failed, so a run's
provider fallbacks are the rows with it set. `prompt_tokens`,
`completion_tokens` and `total_tokens` come from the response's `usage`, each
null when the response did not give it. For an `error` row, `failure` is
why no answer came, one of the judge's `FAILURE_KINDS` (`http-429`,
`http-4xx`, `http-5xx`, `timeout`, `network`, `empty`, `other`), and
`http_status` the status when the provider answered with an error status;
both null otherwise, and on rows written before migration 0025. `at` is
when the step recorded it.
A failed chain call's calls are recorded too, and a retried step attempt's
calls are new rows: each was a real call. The row holds no key, no message
and no error text (`apps/pipeline/src/core/usage.ts`). The fake driver
records one `ok` call per answer with no tokens.
Totals per day group by the slot's day, UTC (`usageByDay` in `usage.ts`);
tokens are summed over the calls that reported them. Retention (#459)
removes rows older than the run-log cutoff (`runLogRetentionDays`,
`docs/settings.md`).

## model_jobs

One job the summarize step handed to the owner's machine (ADR 0025, #457):
`id` (`j` and 24 random hex digits), `task` (`summarize`), `topic_id`, the
summary `reason` it was made for, `created_slot` (the run that made it),
`prompt_version`, `status`, `created_at`, `answered_at`, the `model` the
runner reported (kept only when it looks like a model name, else
`unknown`), `answer_id` (which posted answer was accepted: its blob is
`answer-<answer_id>.json`, so a losing post cannot replace it), and
`used_slot` (the run whose summarize step used the answer).
`status` is `pending`, `answered`, `failed` (the runner reported it could
not answer), `used`, `rejected` (the answer failed the step's check) or
`expired` (too old, the reason or prompt version changed, or its blobs are gone). Every change
is a conditional update guarded by the status it leaves
(`apps/pipeline/src/core/queue.ts`). The partial unique index
`model_jobs_open` keeps at most one pending or answered job per wave and
task; `model_jobs_topic` serves the step's lookups, `model_jobs_pending`
the runner's poll and `model_jobs_created` (0013) the `queue-misses` alert. The row holds no text: the request and the answer are blobs under
`raw/<created_slot>/jobs/<id>/`, removed with the raw responses
(`rawRetentionDays`). Nothing removes these rows yet. Left out of the data
export.

## assign_jobs

One job the assign step handed to the owner's machine (ADR 0030, #603): a
batch of echoes without a topic and its shortlist. `id` (`a` and 24 random
hex digits), `created_slot`, `prompt_version`, `status`, `created_at`,
`answered_at`, `model`, `answer_id` and `used_slot`, as in `model_jobs`,
with the same statuses and the same conditional updates
(`apps/pipeline/src/core/assign-queue.ts`). It has no echo or topic
column: which echoes a job holds is in its request blob, which the step
reads for the few open jobs. Its own table, migration 0018, because
`model_jobs` checks `task` against `summarize` alone and a migration only
adds. `assign_jobs_open` serves the step's and the poll's reads of open
jobs, `assign_jobs_created` the `queue-misses` alert. The row holds no
text: the request and the answer are blobs under
`raw/<created_slot>/jobs/<id>/`, removed with the raw responses. Nothing
removes these rows yet. Left out of the data export.

## Not in this schema

- Model-written short titles (`shortTitles` in the read contracts): the
  summarize contract has no such field yet (#44).
- Editors: the desk's sign-in method names them (#74).
- Usage of the review's model calls: `model_calls.task` is checked against
  `assign` and `summarize` only, and a CHECK cannot be widened by an adding
  migration, so verdict calls are not recorded yet.
- Subscriber data: the private database, below.
- Fetched page text for enrich (#45, `raw/<slot>/enrich/`) and raw
  responses (#26), both removed by retention (#38): blob storage.

# Private database schema

`bd-private` holds the mailing list and what was sent to it (ADR 0012), and
nothing else; ADR 0019 keeps its rows out of the agent's session. The
drizzle definitions are in `packages/private-db/src/schema.ts`, the SQL in
`packages/private-db/migrations`, and the same test compares the two. It is
its own package so content-database code cannot name these tables: no
`scripts/check-deps.ts` rule for content code allows `@bd/private-db`. The
one place that may is the pipeline core's subscription flow
(`apps/pipeline/src/core/subscribe`, #81). Local mode keeps it in
`private.sqlite` in the data folder, migrated by the local adapter with
the embedded migrations (`PRIVATE_MIGRATIONS`, `SHA256SUMS` beside them as
for the content database); on Cloudflare it is not bound yet (#82, #83
bind it).

**Who decided it.** The tables and columns are the agent's proposal (#18),
taken from the issue, ADR 0012, the desk mail contract (`DeskMail` in
`packages/contracts/src/desk.ts`) and #156, #157 and #81, for the owner to
review in the PR. The conventions are the content database's.

## subscribers

One address on the list; `email` is unique and stored normalised by the
code that adds it. `lang` is the email language (`en`, `zh` or `ja`, a
CHECK); `script` is `Hant` for a reader of Traditional Chinese, stored as
`lang = 'zh'`, and null otherwise (migration 0004, ADR 0032; `readerLanguage`
and `storedLanguage` in `@bd/private-db` convert). `edition` is `morning` or
`weekly` (the `MailKind` names). "None" is not an edition: it is
`status = 'unsubscribed'`. `status` is `pending` until the confirmation link
is opened. `added_via` is `form` or `desk`; `added_by` names the editor and
is set exactly for `desk` (a CHECK). `bounces_in_a_row` counts bounces since
the last delivery that did not bounce; `stopped_at` is set when sending
stops after three in a row (#157) and is null while mail still goes out.
The confirm link's token (48 hours) is the row's `id` and the time it was
made, signed with `SUBSCRIBE_SECRET`, and stores nothing. The subscriber's
own token (the preferences and unsubscribe links, no expiry) is signed over
the `id` and `token_key`, a random value per row (migration 0001, #81; ADR
0012 keeps tokens in this database): set when the row is made, or on first
use for a row with `''`. Replacing one row's `token_key` revokes that
subscriber's links only (`apps/pipeline/src/core/confirm-link.ts`). The subscribe form adds a row
as `pending`, `edition = 'morning'`, `added_via = 'form'`, in the page's
language; a row that unsubscribed goes back to `pending`; the confirm link
sets `confirmed` and `confirmed_at`; unsubscribing sets `unsubscribed` and
`unsubscribed_at`. The digest's recipients are the `confirmed` rows of its
edition with no `stopped_at`.

## sends

One email sent to the list. `kind` is a `MailKind`. The two editions carry
`edition_key`, the edition's day in the site's time zone, and a partial
unique index sends each edition once; hand-written emails have none (a
CHECK). `subject` is a hand-written email's; `status` is `sending`, `sent`
or `held` (a held edition is skipped and kept as a row, #156; the
pipeline holds an edition with nothing in it, `created_by` = `pipeline`,
#83). `created_by` is the editor, when there is one. `content` (migration
0003) is a hand-written email's words as JSON: its template, subject and
each language's fields, so a retry in a later run sends the same words;
null for the editions.

## deliveries

One send to one subscriber, keyed `(send_id, subscriber_id)`, so the same
send can never reach a person twice (#157). `status` goes from `queued` to
`sent`, then `delivered` or `bounced`, or `failed` when the transport
refused it; `attempts` counts tries. `error` is the transport's short
message, never the address. A deleted subscriber's rows keep their counts
for Recent sends; the id they hold no longer leads to an address.

## alert_mails

The alerts mailed to the owner (#84, `apps/pipeline/src/core/mail/alert-mail.ts`),
one row per alert so each is mailed once. `key` names the alert:
`run-failed:<slot>`, `no-run:<last run's slot>` or
`verdict-waiting:<verdict id>`; `kind` is the part before the colon. No
address is stored: the owner's comes from the `ALERT_EMAIL` secret.

## setup_steps

First-run setup (#153, `apps/pipeline/src/core/setup.ts`): one row per step
the desk has settled, `step` one of `summaries` (`choice` the provider preset,
or `none` for titles only), `sources`, `scan` (the first scan was asked for)
and `finished`, with the editor and the time. A step with no row is not done,
so setup resumes at the first one missing. Migration 0008 writes `finished`
for an instance that had finished a run before setup existed. While local
mode waits for setup (`BD_SETUP=wait`, its default), a new install with no
run and no `scan` or `finished` row runs nothing. `summaries` = `none` makes
every run titles only. No key is ever stored here: local mode keeps a key
typed in setup in `keys.env` beside the database (owner-only), and on
Cloudflare it is a Worker secret.
