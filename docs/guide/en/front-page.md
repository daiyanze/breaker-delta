---
title: The front page and a topic page.
summary: Wave height, rising waves, waves going flat, and every kind of change.
updated: 2026-12-11
group: reading
order: 11
---

## The front page

The front page is the latest edition: what the site saw at its last run.
Its line under the masthead gives the edition, the sea state, how many
waves are up and how many formed today.

- **The headlines** are the tallest waves, in three sizes. The index beside
  them lists every wave up now, by height.
- **The tide table** shows what became a wave today, at the hour it formed.
  It is left out on a day with fewer than 2 new waves (setting
  `tideMinWaves`).
- **Fading notices** list waves that are losing height.
- **Were we right?** shows tests coming due and verdicts just in. See
  [the track record](track-record.md).
- **The classifieds** are echoes that have only one source so far, each
  waiting for a second.

The sea state is calm with fewer than 2 waves formed today, moderate with 2
or 3, and choppy with 4 or more. It is a fixed rule of the design, not a
setting.

## Wave height

The number beside every headline is the wave's height. It has no unit: it
only means something next to other waves. Code computes it at every run
from four things:

- **Echoes**: how many items mention the story.
- **Sources**: how many independent sources they come from. Each source
  after the first adds half again to the height by default (setting
  `sourceBonus`).
- **Attention**: points, stars and replies, where the source reports them.
  Attention counts on a log scale, so one very popular item cannot carry a
  wave alone.
- **Freshness**: each echo counts half as much every 24 hours by default
  (setting `halfLifeHours`).

So with nothing new, a wave's height only goes down. Adding an echo from a
new independent source never lowers it.

## Rising and going flat

A wave is **rising fast** when its height is at least 50% above its height
24 hours earlier, by default (setting `risingPercent24h`). It is counted
once when it crosses that line, not again at every run while it stays
above it.

A wave **goes flat** after 7 days with no new echo, by default (setting
`calmAfterDays`). It leaves the front page, and its page stays. A new echo
brings it back up.

## A topic page

Each wave has its own page.

- **The header** gives its height and rank, or its peak once it has gone
  flat.
- **The life of a wave** charts its height at each run, and marks when it
  formed, peaked, got a new or corrected summary, and went flat.
- **What happened** is the summary, in the reader's language.
- **The clippings** are its echoes: every one links to the item the site
  actually fetched, with the source's own headline. The first marks where
  the story started.
- **Will we be right?** is its test. See [the track record](track-record.md).
- **Also up right now** lists 3 other waves by default (setting
  `relatedWaves`).

## Summaries and their labels

A summary is written when a topic becomes a wave, and written again once 5
new echoes have come in by default (setting `rewriteAfterNewEchoes`). At
most 3 summaries are written per run by default (setting
`summariesPerRun`), so a new wave may wait a run or two for its summary.

A published summary is never edited. A new version, a correction or a
withdrawal is a new record, and the topic page and the list of changes show
it. A summary can carry two labels, which code adds, never the model:

- **Unverified**: the summary names a person or a company in connection
  with an appointment or dismissal, a lawsuit, or an accident or casualty,
  and fewer than 2 first-hand sources back it, by default (setting
  `factGateFirstHandSources`); or a name or a figure in its headline or
  text appears in none of the sources it cites. The note under it says
  which.
- **Source text not read**: the summary rests on the sources' titles and
  descriptions only.

## What changed

The list of changes shows what each edition did differently from the one
before. There are seven kinds:

- **New wave**: a topic became a wave.
- **Rising fast**: a wave crossed the rising line.
- **Summary updated**: a new version of a summary.
- **Correction**: a summary was corrected.
- **Withdrawn**: a summary was withdrawn.
- **Verdict in**: a wave's test was judged.
- **Went flat**: a wave went flat.
