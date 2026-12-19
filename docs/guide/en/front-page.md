---
title: The front page and a topic page.
summary: Wave height, rising waves, waves going flat, and summary labels.
updated: 2026-12-11
group: reading
order: 11
---

## The front page

The front page is the latest edition: what the site saw at its last run.
The line beside the site's name gives the edition, how many waves are up
and how many formed today.

- **The tiles** are the ten tallest waves, read left to right and top to
  bottom by height. The largest is the lead, with its wave height on the
  sun. A warm tile formed today, a grey one is going out, a blue one is
  neither.
- **Two tiles are not waves**: the subscribe form (when the site sends
  email) and the earlier editions.
- **More waves** under the tiles lists the next ones by height.
- **Daily, weekly, monthly** are three reports: the tallest waves of the
  day, the week (from Monday) and the month, each by the tallest it stood
  at a run in that period, with how many waves were up and how many of
  them formed in it. Code compiles them from each run's wave heights;
  nothing in them is written by a model. A tile opens its report, where
  you can move to the period before or after. All three are also under
  **Reports** in the navigation.
- **Sections** groups the waves by category, one item per category that
  has a wave now, in the order of their tallest wave: the tallest as a
  headline, up to two more under it. A wave with no category is in none.
- **Wave ranking** shows the ten tallest waves as rows. Each bar is as
  long as the wave's height against the tallest, and a red number formed
  today. Its link opens the whole ranking.

An earlier edition's own page shows that run in the same tiles. Its lead
names the edition and its day, the "Earlier editions" tile has the way back
to the latest edition, and the list under the tiles holds every other wave
of that run.

The **tide table** has its own page, "Tide table" in the navigation. It
shows what became a wave today, at the hour it formed, or the waves still
up from the last 24 hours or 7 days. On a day with fewer than 2 new waves
(setting `tideMinWaves`) it draws no chart for today and says so.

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
- **Also up right now** lists 3 other waves by default (setting
  `relatedWaves`).

## Summaries and their labels

A summary is written when a topic becomes a wave, and written again once 5
new echoes have come in by default (setting `rewriteAfterNewEchoes`). At
most 3 summaries are written per run by default (setting
`summariesPerRun`), so a new wave may wait a run or two for its summary.

A published summary is never edited. A new version, a correction or a
withdrawal is a new record, and the topic page shows it. A summary can carry two labels, which code adds, never the model:

- **Unverified**: the summary names a person or a company in connection
  with an appointment or dismissal, a lawsuit, or an accident or casualty,
  and fewer than 2 first-hand sources back it, by default (setting
  `factGateFirstHandSources`); or a name or a figure in its headline or
  text appears in none of the sources it cites. The note under it says
  which.
- **Source text not read**: the summary rests on the sources' titles and
  descriptions only.
