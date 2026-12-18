# 0038 Waves are radar events

Date: 2026-12-18. Status: proposed (agent); the owner accepts it by merging.
Follows ADR 0037. Touches no invariant: code still decides (invariant 1),
participants are still counted per participant (invariant 3), and every
threshold still comes from settings (invariant 9). What changes is which
code: the site stops running its own wave rules and runs radar's event
model.

## Goal

The owner (2026-12-18): "把 breakerdelta 的算法换成 @breakerdelta/radar 的事件
模型". Whether a topic is a wave, its scores, its state and what the mail
sends all come from `@breakerdelta/radar`'s functions. Breaker Delta keeps
fetching, storage (D1 and local SQLite), scheduling, model calls, pages,
mail and the API. A rule the site needs that radar lacks is added to radar,
never patched here.

ADR 0037 moved the v2 topic rules into radar unchanged
(`@breakerdelta/radar/topic`). This ADR retires them for radar's event
model: the seven independence rules, participants, the early score, heat,
the state machine `echo -> resonance -> wave -> ebb -> closed`, the
attention gate, rising, lead time and delivery dedupe.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Replace the site's algorithm with radar's event model; the site keeps fetch, storage, scheduling, model calls, pages, mail and API | owner, 2026-12-18 |
| Missing rules go into radar, not the site | owner, 2026-12-18 |
| `packages/core` keeps only adapters (echo -> `Obs`, settings -> `Params`) and site wording | owner, 2026-12-18 |
| Every fetch group has `tier`, `kind`, `role`, written in `launch-groups.ts`, with tests | owner, 2026-12-18 |
| State, early, heat, lead time and rising stored in the content database; migrations only add | owner, 2026-12-18 |
| The site shows radar's five states: 回声 echo, 共鸣 resonance (replaces the early-signal band), 浪 wave, 退潮 ebb (replaces "flat"), 关闭 closed | owner, 2026-12-18 |
| Topic grouping unchanged: one assign-model topic is one radar event. Grouping by radar's recall is a later goal | owner, 2026-12-18 |
| Both algorithms run side by side for one release (shadow mode); the default switches after a comparison report passes | owner, 2026-12-18 |
| The report (on the production export, replayed without the attention gate, which production predates) passed: the default is `radar` (#704) | owner, 2026-12-18 |
| Runs on the recorded fixtures, which hold no media echo, keep `v2` until the fixtures carry one: the preview seed, `bun run local`'s check, `simulate` | owner, 2026-12-18 |
| The labels in the table under "Fetch groups" | agent's proposal |
| The settings -> `Params` table | agent's proposal |
| Off-scope echoes are left out of the event; rank by heat; revision rule; digest as the morning mail's dedupe | agent's proposal |
| The `waveAlgorithm` setting and what the old columns hold after the switch | agent's proposal |
| Everything else below | agent's proposal |

## Decision

### 1. Fetch groups carry radar's labels

Each `LaunchGroup` gets `radar: { tier, kind, role }`, radar's
`SourceTier`, `SourceKind` and `SourceRole`. The existing `tier`
(`first_hand` / `relaying`) stays: the sources page shows it.

| Group | tier | kind | role |
| --- | --- | --- | --- |
| official_blogs | source | official | editorial |
| github | source | hub | editorial |
| hackernews | source | community | editorial |
| huggingface | source | hub | editorial |
| hf_spaces | source | hub | editorial |
| openrouter | source | hub | editorial |
| arxiv | source | official | editorial |
| daily_papers | source | community | editorial |
| producthunt | source | community | editorial |
| gh_releases | source | official | editorial |
| federal_register | source | official | editorial |
| bluesky | source | social | editorial |
| tech_media | diffusion | media | editorial |
| devto | diffusion | community | editorial |
| lobsters | diffusion | community | editorial |
| stackexchange | diffusion | community | signal |
| mastodon | diffusion | social | signal |
| wikipedia | diffusion | community | signal |
| app_store | diffusion | hub | signal |
| google_news | mainstream | media | relay |

Rules the test holds (`launch-groups.test.ts`):

- `first_hand` groups are `source`; `relaying` groups are not.
- `kind: hub` exactly for the groups with `datedByPublication: false`:
  radar never calls a hub's item stale (`staleExemptKinds`), which is what
  that flag meant (#655). So arXiv is `official` and Daily Papers
  `community`, not `hub`, and keep their staleness.
- `role` equals the default of the `groupRoles` setting (`editorial` when
  it names none). The setting stays and overrides the label, as it does
  today (invariant 9).
- Only `google_news` is `mainstream`: lead time L2 is "first mainstream
  outlet", and Google News is the only group made of general outlets.
  `tech_media` is `diffusion`: specialist press.

### 2. One topic is one event; one echo is one observation

The topic id is the event id. Grouping stays with the assign model.

`toObs` (`packages/core/src/radar.ts`) maps an echo to radar's `Obs`:

| `Obs` | From |
| --- | --- |
| `item` | echo id |
| `url` | echo URL (already normalised at ingest) |
| `title`, `text` | echo title, excerpt (`""` when none); read by code only, never printed |
| `author`, `canonical`, `outlinks` | not stored yet: absent / `[]` |
| `source` | fetch group id |
| `tier`, `kind`, `role` | the group's labels, `role` overridden by `groupRoles` |
| `participant` | `participantOf` with the group's rule (#658, unchanged) |
| `mediaGroup` | none |
| `hits` | the echo's heat at the slot (latest `echo_metrics` row), 0 when none |
| `publishedAt` | `published_at`, or `first_seen_at` when none |
| `firstSeenAt` | `first_seen_at` |

An echo the assign model judged off scope (`scope = block`) is left out of
the event: radar's engine never puts an irrelevant item in an event. Today
such an echo still adds height; after the switch it adds nothing.

With no author, canonical URL or outlinks stored, independence rules 4
(same author), the canonical half of rule 5 and rule 7 (citation) have no
input and never fire. Rules 1, 2, 3, 5 (wire credits and reprint lines in
the excerpt) and 6 (near duplicate) work. Recording those three fields at
ingest is a follow-up, not part of this ADR.

### 3. Settings -> Params

`toParams` starts from radar's defaults and sets the keys below from the
site's settings; a new setting `radarParams` (an object of radar `Params`
keys, default `{}`) overrides any radar key last, so every radar threshold
is a setting (invariant 9).

| radar `Params` | Site setting |
| --- | --- |
| `waveParticipants` | `waveThreshold` |
| `attentionThreshold` | `attentionThreshold` |
| `attentionWeights` | `attentionWeights` |
| `heatHalfLifeHours` | `halfLifeHours` |
| `heatNormalisation` | `heatNormalisation` (`group` -> `source`, `none` -> `none`) |
| `heatReferencePercentile` | `heatReferencePercentile` |
| `roleWeights` | `roleWeights` |
| `momentumHours` | `momentumHours` |
| `risingNewParticipants` | `risingNewParticipants` |
| `staleHours` | `staleHours` (0 for recorded fixtures, as today) |
| everything else | radar's default, or `radarParams` |

`calmAfterDays`, `heightScale`, `sourceBonus`, `maxEchoesPerGroup`,
`heightPerParticipant`, `earlyThreshold`, `earlyGroups`,
`earlyHeatPercentile` and `mediaGroups` are v2's and have no radar
counterpart; they stay in the schema until the v2 code is deleted, and say
so in `docs/settings.md`. radar's `ebbHours` (48) and `closeDays` (7)
replace `calmAfterDays` (4).

### 4. The compute step runs `evaluate`

For each live topic, the compute step builds the observations, reads the
topic's previous radar result (state, peak heat, wave time: from its latest
point before the slot, so a retried slot computes the same thing) and its
attention round (`latestAttention`, the floor of the mean of its votes, as
today), and calls radar's `evaluate`. Heat references are radar's
`sourceHeatReferences` over every echo first seen in the last
`heatReferenceDays`.

- **Attention.** The site passes its round score as `attention`; a topic
  never scored passes `null`, so it waits at echo; `attentionThreshold` 0
  turns the gate off in radar (`passesGate`). The attend step scores a
  topic when radar says it would leave echo were the gate open
  (`evaluate` with `attention` left out), instead of v2's
  `needsAttention` and `isEarlyCandidate`, and again when its participants
  double, as today. A state reached stays (radar's rule), so a wave is
  never gated again, as today.
- **Rank.** Waves are ranked by heat, highest first, ties by id: radar's
  digest order, exported by radar as a function so the site does not
  restate it.
- **Revision.** An event's revision moves when its state or its
  participants change: radar's engine rule, exported by radar as a pure
  function.
- **Now.** radar's `now` is the slot's start, or the latest first sighting
  of an echo first seen in this slot if later: the scan runs after the slot
  starts, and radar ignores an observation seen after `now`. Both come from
  the database, so a retried slot gets the same `now`.
- **Live topics.** Not closed, and either in resonance, wave or ebb, or
  with an echo first seen within `closeDays`. A closed event is final.

### 5. What is stored (migration 0024, adds only)

A new table `event_points`, one row per topic and slot, beside
`wave_points` rather than inside it: in shadow mode radar computes topics
v2 does not (an echo topic with an echo in the last `closeDays`), and a
`wave_points` row for them would be read by v2's pages as a v2 point. Its
columns: `slot`, `topic_id`, `state` (the five states), `early`, `heat`,
`peak_heat`, `wave_at`, `lead_hours`, `to_wave_hours`, `momentum`,
`rising`, `participants` and `revision`. As for `wave_points` (#449), a
row is written for every topic in resonance, wave or ebb, and for an echo
only when its revision moved or the slot already has its row. `topics`
gains `event_state`, the latest, for the pages' filters. A table
`event_deliveries` (`event_id`, `revision`, `kind`, `reason`, `at`) records what
the morning mail carried, radar's delivery record.

### 6. Shadow mode, then the switch

A setting `waveAlgorithm`, `v2` or `radar`:

1. **Shadow (one release, default `v2`).** Both run every slot. v2 writes
   what it writes today and decides the board, the changes and the mail.
   radar writes only `event_points` and `topics.event_state`. Nothing a
   reader sees changes. The attend step keeps v2's candidates, so radar's
   gate sees only the rounds v2 asked for; the comparison report also
   replays radar with the gate open, to show what that hides.
2. **Compare.** `scripts/compare-algorithms.ts` replays both rules over one
   database (the owner's `wrangler d1 export bd-content`) and reports waves
   formed, time to wave and lead time, and the ten topics that differ most
   (ids and states only, invariant 6).
3. **Switch (default `radar`)**, after the owner reads the report. radar
   decides: the old `state` column holds radar's state mapped to v2's
   (`wave` -> `up`, `ebb` and `closed` -> `flat`, `echo` and `resonance` ->
   `echo`), `height` holds heat and `rank` the heat rank, so anything still
   reading them keeps working. `formed_at` is when the event first became a
   wave, `went_flat_at` when it first ebbed.
4. **Delete** the v2 code (`nextTopicStatus`, `waveHeight`,
   `rankByHeight`, `isEarlyCandidate`, `leadTimes`, `crossedRising`,
   `needsAttention`) and its settings one release after the switch.

### 7. What readers see after the switch

- The read contracts carry `eventState` and, where a topic is shown,
  `early`, `heat`, `leadHours`, `toWaveHours` and `rising`.
- **Front page and `/waves`:** waves (state `wave`) ranked by heat; the
  early-signal band becomes the resonance band (events in `resonance`,
  highest early score first, at most `earlyShown`); ebbing waves are
  labelled 退潮 where v2 said "flat"; closed events leave the board.
- **Topic page:** the state word in five states; lead time from radar
  (`leadHours` to the first mainstream outlet, `toWaveHours` to the wave).
- **`/api/v1`:** the same fields; `state` keeps v2's values for one
  release beside `eventState`, then follows it.
- **Changes:** `wave_formed` when an event first becomes a wave (with its
  first summary, as today), `wave_rising` when radar's `rising` turns true,
  `went_flat` when it first ebbs.
- **Mail:** the morning mail lists radar's digest (waves by heat, then
  resonances by early score, at most `digestMaxItems`), and an event it
  carried comes back only when its revision moved (`digest`). Each carried
  event is a row in `event_deliveries`.

## What changes in results

- Fewer waves made of copies: wire reprints and near duplicates no longer
  add participants (rules 5 and 6). Rule 6 compares only items that both
  have body text (radar 0.4.3): two title-only echoes that share a headline
  (a project's name on a model hub and on a launch site) stay independent.
- A wave needs one participant that is not `source` tier: three first-hand
  groups alone (say a lab blog, Hacker News and GitHub) make a resonance,
  not a wave, until a diffusion or mainstream outlet carries it.
- Waves ebb after 48 quiet hours (and heat under 30% of peak) instead of
  going flat after 4 days, and close after 7 days.
- Lead time L2 counts Google News only, not tech media.
- Off-scope echoes add no heat.
- Height becomes heat: different numbers, a different rank.

The comparison report measures each of these on real data before the
switch.

## Consequences

- `packages/core`, `packages/contracts`, this ADR and the check-deps rule
  are protected paths: the owner merges those PRs.
- `@bd/core` depends on `@breakerdelta/radar/core` and
  `@breakerdelta/radar/contracts` besides `/topic`; radar's tests keep
  those folders free of IO, clock and runtime APIs, so both Workers bundle
  them.
- radar gains: a `./contracts` export, `rankWaves` and `nextRevision`
  (0.4.0), and `sourceHeatReferences` over plain rows (0.4.1). The shadow
  run on local fixtures found three radar bugs, fixed there: a signal
  item seen first made the report it copied a duplicate, and an event with
  no forming participant closed at once, for good (0.4.2); a shared
  headline with no body made two items near duplicates (0.4.3). Each is a
  radar release, then a version bump here.
- Rebuilding a slot computed before the switch recomputes it with the
  algorithm `waveAlgorithm` names now, like any settings change (ADR 0036).
