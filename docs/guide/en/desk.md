---
title: The desk.
summary: Where you set up an instance, confirm verdicts and correct summaries.
updated: 2026-12-11
group: operating
order: 21
---

## Opening the desk

The desk is `/admin` on your site. Readers never see it. Who can open it is
set where the instance runs, never in the desk itself:

- **This machine only**, with no sign-in: the default. On your own computer
  the desk opens at once. On Cloudflare it lets nobody in until you pick
  another method.
- **A password**: set `DESK_SIGN_IN` to `password` and `DESK_PASSWORD` to a
  long password. After 5 wrong tries, password sign-in pauses for 15
  minutes by default (settings `deskSignInTries` and
  `deskSignInPauseMinutes`), and a sign-in lasts 12 hours (setting
  `deskSessionHours`).
- **Cloudflare Access** in front of the site: `DESK_SIGN_IN=access`, with
  `DESK_ACCESS_TEAM`, `DESK_ACCESS_AUD` and `DESK_EDITORS` (the editors'
  email addresses).
- **Your own sign-in proxy**: `DESK_SIGN_IN=proxy`, with
  `DESK_PROXY_SECRET`, `DESK_EDITORS` and, if it is not
  `x-forwarded-user`, `DESK_PROXY_HEADER`.

There is no password reset by email: the password is where you set it.

## First-run setup

Until setup is finished, the desk shows five steps instead of its tabs.
Nothing is published before the first scan ends, and every choice can be
changed later in Settings.

1. **Who can open the desk**: the sign-in method above.
2. **What your site is called**: the name in the masthead, page titles,
   share pictures and emails (the `siteName` setting). Breaker Delta is the
   name of the project's own sites, so setup asks for a name of your own
   and refuses that one, and its Chinese and Japanese names, 浪尖 and
   波頭. You can say that your site runs on Breaker Delta.
3. **Who writes the summaries**: the recommended default model chains, one
   provider for every task, a local model, or none (headlines only). A key
   is tested with one call; a failed test says why (wrong key, no credit,
   no answer). See [Models](models.md).
4. **Which sources to read**: a starter set of source groups, each with a
   switch.
5. **Run the first scan**: it takes a few minutes. When it ends, the front
   page is live.

## Settings

Every setting in one form, saved with "Save settings". A saved change
applies from the next run, and every change is kept in the history. A
value outside a setting's range is refused, with the reason beside it.
[Settings](settings.md) lists what each one does.

The same tab has each source group's switch and minimum interval: a group
switched off is not fetched, and a group is fetched no more often than its
interval. Adding a new group is a change to the code, in
`apps/pipeline/src/sources/launch-groups.ts`.

When no model can group echoes or write summaries, the tab says so, and
"Use the default model chains" puts back the chains the running version
ships.

## Verdicts

The tests that came due, with the outcome the model proposed and its
evidence. Confirm it, or overrule it and write down why. A confirmed
verdict can be revised later: the revision is a new record and the earlier
one stays, struck through. See [the track record](track-record.md).

## Topics and corrections

- **Topics**: find a topic, then merge two, split one, rename it or move an
  echo to another topic. A merged topic's address redirects to the one it
  went into. Old quiet topics can be deleted here too, at most 500 at a
  time by default (setting `deskDeleteTopicsMax`). While news images are
  on (setting `newsImages`), a topic's image can be hidden here, or shown
  again; the wave's own picture stands in its place.
- **Corrections**: correct or withdraw a published summary. The change is
  a new record; the reader sees the correction on the topic page and in
  the list of changes.

An action that changes what readers see first shows how it will look, and
is sent from there. Every action is written to an audit log.

## Scans

The log of runs: what each scanned, the echoes and waves it found, its
model calls, and the summaries it left unwritten. "Retry this slot" runs
the latest run's missing source groups and later steps again, at most 3
times an hour by default (setting `deskSlotRetriesPerHour`).

## Mail

Where the instance sends email, the Mail tab shows the next edition with a
preview and a test send, holds an edition, writes a one-off email
(a notice, a correction, an announcement or a letter), and lists the
subscribers: counts, a search by address, an export, deleting one person,
and adding people by hand, at most 200 at a time by default (setting
`mailAddLimit`). Turning mail on is in [Settings](settings.md) and, on
Cloudflare, in [Deploying to Cloudflare](cloudflare.md).
