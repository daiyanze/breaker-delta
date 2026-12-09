# 0015 UI: Tide Paper, no landing page, "edition" is a display name

Date: 2026-11-21. Status: accepted. Amended by 0026 (2026-12-09): the
official root domain has a landing page; an instance still has none.

## Decision

- UI components are built from the Tide Paper design system. No third-party
  component library is used (WunderUI, named in the original design, is
  cancelled). Colours, type sizes and spacing come from its tokens.
- There is no separate landing page. `/` is the English front page; the
  explanation of echoes, waves and the 14-day review is on the About page.
- The UI shows each run as an "edition" on a newsstand and lets readers look
  back over the last 7 days. An edition is one run's time slot read back from
  `runs` and `wave_points`. The data model still has no editions (0002) and no
  snapshot store is added. Nothing may assume a 60-minute run interval.
- Interactive parts (newsstand, charts, theme switch, menus, search, the
  cookie choice bar) are client components; pages stay server-rendered.

## Why

The newspaper design is the product's face; a generic component kit would
fight it. Reading editions from data that already exists keeps one source of
truth.

## Amendment (2026-12-01): the days are a setting

The owner's decision, 2026-12-01 ("不给。这个7天最好做成设置，可以到admin里去修改",
asked whether a site stopped for over 7 days still shows its last edition):
where this ADR says the UI "lets readers look back over the last 7 days",
read: over the last `editionDays` days. `editionDays` is a setting (ADR
0008), 7 by default, that the desk can change (its Settings tab is #75 and
#140). A run older than that is no edition: not by its slot, not as the
latest and not on the front page's share card, so on a site that stopped for
longer those show none. The limit deletes nothing.

Accepted by the owner as the agent proposed them, 2026-12-01. The agent asked
in its session whether a topic's share card should be limited too (recommended:
no) and whether the name, the range 1 to 30 and calendar days are right
(recommended: yes); the owner answered "都按建议":

- An exception: a topic's share card still names the last finished run (its
  slot, time and day), however old. The read contract's card has no null
  there (`ShareCardData` in `packages/contracts`), and changing it is a
  contract change of its own.
- The setting's name, its bounds (1 to 30), and counting calendar days in the
  site's time zone with today included (as #316 counted the 7).
  `docs/settings.md` gives the reasons.

Still the agent's proposal, awaiting the owner: the limit is on editions.
Topic pages, changes, echoes and sources are read as before, so a topic still
shows its rank and height at the last run. What a stopped site says is #137's,
and `wire-site` (#327) waits for it (owner, 2026-12-01).
