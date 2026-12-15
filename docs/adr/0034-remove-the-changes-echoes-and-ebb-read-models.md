# 0034 Remove the changes, echoes, ebb and classifieds read models

Date: 2026-12-15. Status: proposed (agent); the owner accepts it by merging.
Amends 0014 (the events are still written, but the site no longer has a
list of changes) and 0033 (the `verdict` change type it left in the read
contract goes with that contract). Touches no invariant.

## Goal

The second half of the removal 0033 began. The owner judged the Changes
page, the Echoes page with its "seeking a second source" classifieds, and
the fading notices to add little for a reader; their pages came off the
site first. This record takes away what was left behind them: the read
models, the API route and the settings that only they used. Echoes
themselves stay, and so do the `events` the pipeline writes.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Delete Changes, the Echoes page, the track record and the fading notices | owner, 2026-12-15 ("这系功能我打算先删除") |
| Remove the pipeline, API, data and code behind them, not only the pages | owner, 2026-12-15, decision card "连数据和代码一起删" |
| Split the work into several PRs, each on its own branch | owner, 2026-12-15, decision card "分成 3 个 PR（新分支）" |
| Keep the Atom feed, read through a narrower `wavesFormed` model | agent's proposal |
| Keep writing every event type | agent's proposal |
| Everything else below | agent's proposal |

## Decision

1. **Read contracts.** `ReadQueries` loses `changes()` and `echoes()`,
   with `ChangesSchema` and `EchoesSchema`. `Edition` loses `ebb` (the
   fading notices and the count of waves gone flat) and `classifieds`.
   `SiteMeta` loses `ebbShown` and `latestChangesShown`.
2. **The feed stays.** The Atom feed (`/feed.xml`) listed the `wave_formed`
   changes. It now reads `wavesFormed({ limit })`: the `wave_formed`
   events up to the board, newest first, each with its topic (a merged
   topic named by its survivor) and code's line of detail. Same entries,
   same words.
3. **API.** `/api/v1/changes` is gone (404, as any unknown path). The API
   serves the board and a topic.
4. **Mail.** The morning email loses its line "N waves went flat
   overnight". A morning with no wave up is empty, whatever went flat.
5. **Settings.** `classifiedsShown`, `ebbShown` and `latestChangesShown`
   are removed. A stored settings row that still holds them reads as
   before: the schema strips unknown keys. `feedLimit` stays; search uses
   it.
6. **UI.** The `FadingNotices`, `LatestChanges`, `Classifieds` and
   `ClassifiedAd` components go. `ChangeRow` and `ChangeRows` stay: the
   editions archive lists its runs with them. The classifieds' tokens and
   design notes stay until the token cleanup that 0033 also left.
7. **Data.** Nothing is dropped. The pipeline still writes all event
   types (`ChangeTypeSchema` and the table's CHECK keep all seven), so the
   history is whole if a later feature wants it back. The site reads
   `wave_formed` for the feed and, as before, `went_flat` for the date a
   topic page says it went flat.

## Consequences

- An outside reader of `/api/v1/changes` gets a 404. The site had no
  announced users of it.
- The fixtures lose `changes.json` and `echoes.json` and gain
  `waves-formed.json`.
- Writing the other event types costs a few rows a run. Whether to stop
  writing them is a separate decision, not taken here.

## Shapes considered

- **Drop the Atom feed with the changes.** Rejected: following new waves
  from a feed reader is the cheapest way to follow the site, and the feed
  needs only the `wave_formed` rows.
- **Stop writing the events nobody reads.** Deferred: `went_flat` is
  still read, the step that writes it writes `wave_rising` beside it, and
  `summary_updated`, `corrected` and `withdrawn` are written with the
  rows they describe. Taking that apart is its own change.
