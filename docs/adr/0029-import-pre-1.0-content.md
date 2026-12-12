# 0029 Import the pre-1.0 content as topics

Date: 2026-12-11. Status: proposed (agent); the owner accepts it by merging.
Makes two narrow exceptions to invariants 1 and 9, for imported topics
only (section "Exceptions"). Everything a run computes stays as it is.

## Goal

Before v1.0.0 (released 2026-12-10) Breaker Delta was another program: twice
a day it wrote an edition of items, and the site at `breakerdelta.com`
served them. That site had real traffic. Its pages are gone: measured on
2026-12-11, `breakerdelta.com/topic/<old slug>` and
`/edition/<date>-<morning|evening>` are sent to the beat by ADR 0026 and
answer 404 there, and `/rising`, `/track-record`, `/archive`,
`/category/…`, `/level/…` answer 404 on the landing page. The goal is that
every old address lands on a v1 page with the same content, and that the
old content is part of the beat, not a separate archive.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Import the old content into v1 | owner, 2026-12-11, in the project thread |
| Import it as v1 data (topics, summaries, echoes), not as a separate read-only archive and not redirects alone | owner, 2026-12-11, on the agent's plan with options A, B, C (chose C; the agent had recommended A) |
| The old editions get pages: an archive by day of the imported data, and an old edition's address moves to its day (item 9) | owner, 2026-12-12, in the project thread ("加旧期号归档页", the agent's recommendation), after noting that old editions had no page and that data from months ago could not be browsed |
| Old topics are waves by import, labelled as imported, not recomputed by the v1 rules | owner, 2026-12-11, on the agent's finding that only 99 of 460 old items reach `waveThreshold` (chose "旧话题按导入直接算浪，标注来源", the agent's recommendation) |
| Imported topics get v1 slugs; the old slug is kept beside it and its address answers 301 (decision 1, amended) | owner, 2026-12-11, in the project thread ("新英文 slug，旧网址 301 过去", the agent's recommendation), after the agent found that 357 of the 364 old slugs hold CJK characters, which the read contracts' `SlugSchema` refuses |
| The import starts when the export is in the blob store, not from a desk action (decision 6, amended) | owner, 2026-12-11, in the project thread ("上传文件后自动开始", the agent's recommendation) |
| Everything else below | agent's proposal, not reviewed |

## The old data

The source is the public repository `daiyanze/breaker-delta-data`:

- `editions/*.json`: 57 editions from 2026-11-11 to 2026-12-11 (morning and
  evening), 460 items. Each item has `title`, `body` and `action` in
  Chinese, `i18n.en` and `i18n.ja` with the same three, a `level` (`must`,
  `watch`, `echo`), `links` (707 distinct URLs in all), `sources` (display
  names written by the old model) and plugin fields (`momentum`, `tickers`).
- `state/seen-topics.json`: the old topic ledger (283 names), which the old
  code used to group items across editions.
- `track-record.md`: the old review ledger. No verdict was ever filled in.

The old program still commits an edition twice a day (the latest on
2026-12-11). The import is safe to run again (decision 6), so the owner can
stop it before or after the first import.

The old site's addresses (the old engine's `apps/web/app`, last at commit
`9a669c7a`): Chinese at the root, English and Japanese under `/en/` and
`/ja/`; `/topic/<slug>`, `/edition/<date>-<slot>`, `/rising`, `/echoes`,
`/categories`, `/category/<key>`, `/level/<level>`, `/sources`,
`/source-<key>`, `/track-record`, `/archive`, `/submit`, `/about`,
`/landing`, `/feed.xml`, `/atom.xml`, `/llms.txt`, `/data/*.json`,
`/api/editions`, `/api/record`. A slug was `slugify` of the topic's first
title (CJK kept, 48 characters, a numeric suffix on collision), with topics
grouped across editions by the old `buildTopics` and numbered in the order
they first appeared.

## Decision

1. **One old topic is one v1 topic.** The import groups the old items with
   the old `buildTopics` (ported as is into the export script, not into
   `packages/core`: it is a one-off reader of a frozen format), over every
   edition from the first, so the old slugs come out exactly as the old
   site made them. The v1 topic gets a v1 slug, made as assign makes one
   (`slugBase`, `freeSlug`) from the English title of its first appearance,
   and keeps the old slug in a new column, `topics.legacy_slug` (unique
   when set; migration, additive). `/topic/<old slug>` answers 301 to
   `/topic/<slug>` (decision 7).

   Amended 2026-12-11 (owner): the old slug was to be the v1 slug itself,
   but 357 of the 364 old slugs hold CJK characters, which `SlugSchema` in
   the read contracts refuses (`^[a-z0-9]+(?:-[a-z0-9]+)*$`). A 301 passes
   the old address's standing in search on to the new one.

2. **Imported topics are marked and frozen.** A new nullable column,
   `topics.imported_from` (the same migration), holds `"pre-1.0"` for an
   imported topic and null for every other. An imported topic:

   - gets `state = "flat"`, `created_at` and `formed_at` at its first old
     appearance, `went_flat_at` at its last appearance plus `calmAfterDays`;
   - has no `wave_points` row, so it is on no board, no edition and no
     rank, and is never in `/changes`, the mail or the track record;
   - is left out of the assign shortlist and of compute, so no new echo
     joins it and no run changes its state (two `WHERE imported_from IS
     NULL` filters, each with a test);
   - is kept by retention like any topic that was a wave (`formed_at` is
     set), with its echoes, which its summaries cite.

3. **Each old appearance is one published summary.** In the order the
   topic appeared, version 1, 2, …: `reason = "formed"` for the first and
   `"new_echoes"` after, `writer = "pre-1.0"`, `model` and
   `prompt_version` null, `unverified = true` (the fact gate never saw it),
   `slot` the old edition's slot (decision 5). `summary_texts` get the
   title and body in `zh`, `en` and `ja`. The old `action` line, `level`,
   `momentum` and `tickers` are not imported: v1 has no place for them, and
   a level is a rank (invariant 1). Summaries are append-only like any other
   (invariant 4): a later fix is a correction, not an edit.

   The old model wrote the titles and bodies, so each passes the checks a
   v1 summary passes before it is stored (invariant 2): no markup, and no
   address that the titles of the echoes it cites lack. A text that fails
   is left out; an appearance with no text left is a discarded summary
   (never shown) and its links are not stored. The topic's stored name is
   the first title that passes.

4. **Old links become echoes only through a fetch.** The old links were
   chosen by the old model, so they are not stored as given (invariant 2).
   The import fetches each URL once, as ingest does, and only a URL that
   answers with a page becomes an echo: its normalised URL, the page's own
   title (data, never instructions; invariant 6), `first_seen_at` and
   `first_slot` at the old edition. Imported echoes belong to one new
   source group, `pre-1.0` (disabled, never scanned), which counts as one
   source; no wave is computed from them (decision 2), so the count does
   not matter. A URL that is already an echo keeps its row and group. The
   other way round is accepted: a URL the import stored first stays a
   `pre-1.0` echo in its frozen topic, so a live source that posts it later
   does not count it toward a v1 wave (ingest keeps the first row of a URL).
   The
   summary's `summary_evidence` cites the echoes of that appearance's
   links that fetched; a summary none of whose links fetched cites none.
   The old `sources` names are dropped: no model-written source name is
   stored or shown (invariant 2).

5. **Slots.** An old edition maps to the slot of its `published_at` when it
   has one, otherwise to 06:00 (morning) or 18:00 (evening) Asia/Tokyo on
   its date, in `SlotSchema` form. No `runs` row is written for these
   slots: no run happened.

6. **The import is a pipeline step, run again safely.** Only
   `apps/pipeline` writes (invariant 7). A script
   (`scripts/legacy-export.ts`) reads a checkout of the data repository and
   writes one JSON file: topics, appearances, texts and link URLs, no
   fetched text. The owner puts the file in the pipeline's blob store at
   `legacy/pre-1.0.json` (R2 bucket `bd-blobs` on Cloudflare, the data
   directory's `blobs/` locally). While it is there, the last step of each
   run, `legacy-import`, imports the next 25 appearances not yet imported
   (fetching 700 links does not fit in one Worker invocation), so the
   import ends after about 19 runs; with no file the step reads one key and
   writes nothing. Everything is keyed by the old topic's key and the
   appearance's edition, so running the same or a newer file again adds
   only what is new: new appearances become new summary versions of the
   same topic. Removing the file stops it. The batch size is a constant,
   not a setting (see "Exceptions").

   The step never fails the run: it is the run's last, and a failed run
   holds the board back. A file that does not parse, an old slug another
   imported topic holds, and an appearance whose writes fail are counted in
   the step's output instead; a failed appearance is tried again next run.
   A run stops starting appearances after five minutes on the import.
   Export once, after the old program has stopped: a newer export can group
   old items under other keys, and an item under a new key is a new topic.

   Amended 2026-12-11 (owner): the import was to be started by a desk
   action; the file starting it needs no desk interface for a one-off job.

7. **Old addresses.** On `bd-web` (the beat) and the landing page (ADR
   0026, section 10, extended with these sections), a GET or HEAD answers
   301:

   | Old path (any of `/`, `/en/`, `/ja/` in front) | Goes to |
   | --- | --- |
   | `/topic/<old slug>` (percent-encoded or not) | `/topic/<slug>` of the topic whose `legacy_slug` it is (decision 1) |
   | `/edition/<date>-<morning\|evening\|None\|pilot>` | `/archive/<date>`, the archive's page of that day (item 9, amended 2026-12-12; was `/`) |
   | `/track-record` | `/record` |
   | `/rising`, `/categories`, `/category/…`, `/level/…`, `/landing` | `/` |
   | `/archive` | the v1 archive page itself (item 9); `/archive/` moves to it |
   | `/source-<key>` | `/sources` |
   | `/submit` | `/about` |
   | `/atom.xml` | `/feed.xml` |
   | `/data/*.json`, `/api/editions`, `/api/record` | 410 Gone (no v1 equivalent with the same shape) |

   The language prefix is kept as v1 spells it: `/en/…` goes to the bare
   path, `/ja/…` stays, and the old Chinese root path goes to the bare
   (English) path, because the same path is a v1 English page. An old
   Chinese visitor lands on the English page with the language switcher;
   the imported topic has Chinese text at `/zh/topic/<slug>`.

8. **The topic page says it was imported.** An imported topic's page shows
   a line under the breadcrumb, in three languages: "Imported from Breaker
   Delta before 1.0. Not measured as a wave by the current rules." Its life
   strip shows the old appearances' dates in place of wave points, and it
   has no call (no prediction). The API's topic shape gains
   `importedFrom` (nullable), a read contract change.

   Amended 2026-12-11 (implementation): the topic shape is left as it is.
   It requires a height, a rank and wave points, which an imported topic
   does not have, and making them nullable would change every reader of
   it. The topic lookup gains a third kind instead, `imported`, with its
   own shape (`ImportedTopicPageSchema`: `importedFrom`, the appearances,
   the latest summary, the earlier versions and the clippings), and the
   API's `/topics/<slug>` serves it as it is. The page's opening line names
   the appearances' count and dates in place of a life strip.

9. **The archive before 1.0** (added 2026-12-12, owner). `/archive`
   shows the newest day with an old edition and `/archive/<YYYY-MM-DD>`
   a given one, in the site's time zone (the old site dated its editions
   in Asia/Tokyo, the official instance's zone, so an old address lands on
   its own day there). An edition published after midnight is filed under
   the next day, so a day inside the archive's span with no old edition
   answers 302 to the nearest later day that has one (else the nearest
   earlier one); a day outside the span is not found. Its header has a filter per day; under it a band
   per old edition of the day, each row an imported topic titled as it was
   in that edition and linked to its page. An old edition is a slot of the
   import's published summaries, so nothing new is stored. Nothing
   measured is shown. The read contracts gain `ArchiveSchema` and
   `ReadQueries.archive({ day? })`, null when nothing was imported or for
   a day with no old edition; the fixture layer derives it from a set's
   imported topics. An imported topic's page links to the archive days it
   appeared on. The site's masthead and footer do not link it yet: an
   instance with no import would link to a page that is not found. For
   the same reason the sitemap does not list it yet.

## Exceptions

- **Invariant 1 (code decides).** An imported topic's state and dates are
  set by the import, from the old editions, not by `packages/core`. It has
  no height and no rank, and nothing ranks it, so no number the model made
  is shown as a measurement. The exception covers rows with
  `imported_from` set and nothing else.
- **Invariant 9 (settings).** The import's batch size and the slot times of
  decision 5 are constants of a one-off job, not settings.
  They are removed with the job once the old program is stopped and the
  last import has run.
- **Invariant 2** is kept, not excepted: links are stored only as fetched
  echoes, source names are dropped. One thing is still worth the owner's
  eye: which URLs were fetched at all was chosen by the old model, the same
  way a summary chooses the echo IDs it cites.

## Left out

- The old track record (no verdicts were filled; invariant 5 forbids
  registering predictions after the fact).
- The old vocabulary and sitemap state (`state/vocab.json`,
  `state/sitemap-seen.json`), which only the old fetchers read.
- Translating old Chinese-root traffic to `/zh/`: v1 cannot tell an old
  Chinese link from a v1 English one on the same path.

## Plan

One concern per PR, into `develop`:

1. This ADR.
2. Migration (`topics.imported_from`, `topics.legacy_slug`), the assign,
   compute and rebuild filters, the desk's refusals, retention test.
3. The `pre-1.0` source group, the export script and the import step
   (batches, fetch, rows).
4. Topic page and read contract (`importedFrom`, the notice, the life strip).
5. Old-address redirects on `bd-web` and the landing page.
6. Owner: stop the old program, release, run the export and put the file
   in `bd-blobs` at `legacy/pre-1.0.json`; the agent checks the old
   addresses after.
