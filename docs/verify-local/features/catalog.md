# See every component in every state

**What it is.** `/_catalog` (#258, ADR 0020 section 12) shows every
component of `@bd/ui` in every state its `<Name>.states.tsx` declares. A
route of the local adapter only: the Cloudflare adapter answers 404. It
reads no query layer, so it is the same with or without a fixture set.

**How to reach it.** `?theme=light|dark` and `?lang=en|zh|ja` pick the
page (default light, English); the links at its top go to the other five.

**Correct looks like:**

- `get /_catalog`: 200. `get` prints the first 2000 characters from
  `<body>`: "This page: light, English.", the links to the six pages, and
  the start of a list of every component with its layer and state names; the
  2000 characters end inside that list. The file `get` saved has the whole
  list, in this order: `Button (primitives): default, solid, secondary,
  link, long, zh, ja`, `CopyLink (primitives): default, copied, failed,
  long, zh, ja`, `Filters (primitives): default, counts, long, zh,
  ja`, `Notice (primitives): default, low, tall, long, zh, ja,
  correction`, `SearchEntry
  (primitives): default, long, zh, ja`, `ThemeSwitch (primitives): default,
  long, zh, ja`, `Band (patterns): default, note, link, long, zh, ja, art,
  art-link, front`, `ClassifiedAd (patterns): default, sun, inverse, own,
  long, zh, ja`, `Classifieds (patterns): default, one, none, long, zh, ja, echoes, open`,
  `Clipping (patterns): default, later, no-link, long, zh, ja`, `Clippings
  (patterns): default, open, one, long, zh, ja`, `DateStrip (patterns):
  default, calm, flat, long, zh, ja`,
  `EchoStack (patterns): default, mid, low, tallest`, `FadingNotices
  (patterns): default, one, none, long, zh, ja`, `Headline (patterns):
  default, formed, fading, tallest, long, zh, ja`, `Index (patterns):
  default, open, quiet, long, zh, ja`, `IndexRow (patterns): default, new,
  down, level, long, zh, ja`, `LanguageMenu (patterns): default, open, long,
  zh, ja`, `Ledger (patterns): default, folded, open, revised, overdue,
  empty, long, zh, ja`,`Mascot (patterns):
  delta-napping, delta-half-awake, delta-standing, delta-walking,
  delta-stretching, delta-sitting, delta-behind, delta-curled-up,
  delta-peeking, breaker-far, breaker-flying, breaker-letter,
  breaker-standing, breaker-floating, breaker-front, breaker-behind,
  breaker-post, breaker-calling`, `Masthead (patterns): default, current,
  open, tools, long, name, zh, ja`, `PageHero (patterns): default, echoes, no-filters, long, zh, ja,
  long-zh, long-ja`, `RecordHero (patterns): default, none, long, zh, ja`,
  `RelatedWaves (patterns): default, one, long, source, zh, ja`,
  `SourceTile (patterns): solid, outline, account, search, mail, code,
  favicon, favicon-solid, favicon-failed, small, large, long, zh, ja`,
  `SourceRow (patterns): healthy, slow, failing, paused, not-scanned, long,
  zh, ja`, `SourceList (patterns): first-hand, relaying, not-scanned, long,
  zh, ja`, `SourceHeader (patterns): healthy, failing, not-scanned, long,
  zh, ja`, `ScanHistory (patterns): default, failing, few, empty, zh, ja`,
  `SourceEchoes (patterns): default, no-link, empty, long, zh, ja`,
  `SourceMembers (patterns): default, few, long, zh, ja`, `Footer
  (patterns): default, no-form, long, zh, ja`, `SubscribeForm (patterns):
  resting, sending, sent, invalid, already, failed, long, zh, ja`,
  `MailAnswer (patterns): default, long, zh, ja`, `Stamp (patterns): due, loud,
  under_review, hit, partial, miss, undetermined, long, zh, ja`, `TicketStub
  (patterns): default, stamped, large, long, zh, ja`, `TicketStubs
  (patterns): default, one, zh, ja`, `TideTable (patterns): default, two,
  late, long, zh, ja`, `TopicHeader (patterns): default, fading, flat,
  many, long, zh, ja`, `VerdictMark (patterns): hit, partial, miss,
  undetermined, under_review, waiting`, `VerdictMarks (patterns): default,
  none, long, zh, ja`, `VerdictSteps (patterns): default, long, zh, ja`,
  `WaveEchoes (patterns): default, folded, open, empty, long, zh, ja`,
  `WaveField (patterns): default, waiting, empty, long, zh, ja`, `WaveLife
  (patterns): default, formed, one, no-events, flat, crowded, long, zh, ja`,
  `WhatHappened (patterns): default, open, unverified, unread, both, short,
  withdrawn, none, long, long-word, zh, ja`,
  `WriterScores (patterns): default, ends, empty, long, zh, ja`. After it,
  the saved file has one section per component with one
  `data-shot="<Name>/<state>"` element per state; its `<html>` is `<html
  lang="en" data-theme="light">`.
- `get "/_catalog?theme=dark&lang=ja"`: the same, with the page's own
  text in Japanese from the site's string tables ("カタログ", "このページ：
  ダーク、日本語。"); the saved file has `<html lang="ja" data-theme="dark">`.
- `get "/_catalog?theme=light&lang=en&shot=Band/long"`: that one state
  alone, the page the screenshot run captures; an unknown component or
  state, or anything after the state (`Band/long/x`): 404. The run
  puts every state of a component on one sheet, with room around each
  (`packages/ui/README.md`).
- `get "/_catalog?theme=sepia"` or `?lang=fr`: 404.
- In a browser: each state rendered with the site's stylesheet; in the
  dark page the paper is dark. The theme switch in the catalog is live
  (an island): clicking it flips the page's theme and stores the choice,
  which the next catalog page then shows instead of its `?theme=`. Clear
  `localStorage["bd-theme"]` to go back.
- From the keyboard (#112): Tab shows a 3px `blue` ring clear of each
  control's edge; Enter on the language menu's button opens it, Esc closes
  it and leaves the focus on the button; a click outside an open menu
  closes it. Every control is at least 44px high, and at 390 wide nothing
  scrolls sideways.
- `bun run ui:screens` passes when no component outside the change differs
  from the base commit, and names the components that do.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy   # get prints pages only from a fixture instance
bun scripts/verify-local.ts get /_catalog
bun scripts/verify-local.ts get "/_catalog?theme=dark&lang=ja"
bun scripts/verify-local.ts get "/_catalog?theme=sepia"
bun scripts/verify-local.ts down
```

**Edges.** A component folder without a states file, or a states file not
listed in `packages/ui/src/catalog/index.ts`, fails
`packages/ui/src/catalog/catalog.test.tsx` in `bun run check`.
