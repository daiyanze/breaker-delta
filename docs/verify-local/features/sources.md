# Read the sources page and a source group's page

**What it is.** `/sources` (#136, boards 15 and 16) lists every source
group the read model knows, in two bands: "Where stories start" (first-hand
groups) and "Where they spread" (relaying groups). Each row has the group's
tile and name with its line under it, a bar of its echoes over the last 14
days with the number beside it, and its status in words. `/sources/<group>`
(boards 22 and 23) is one group's page: a breadcrumb, the large tile and the
name, four figures, "Has it missed scans?", "What it brought today",
"Waves it took part in" and "Who is inside".

**How to reach it.** "Sources" in the masthead; a row's name on `/sources`
opens its group's page, and the breadcrumb's "Sources" goes back.
`/zh/sources` and `/ja/sources` are the same pages in Chinese and Japanese
(`languages.md`).

**Correct looks like:**

- `get /sources` on `busy`: "Where we listen.", "6 of 8 source groups
  reported at 14:00."; four rows in each band. Statuses in page order:
  Healthy, Healthy, Healthy, "Slow since 14:00" (Bluesky), Healthy,
  "Failing since 11:00" (Google News), Healthy, Healthy; the two problems
  are `<p class="SourceRow-status" data-problem>`, red and bold. Each bar is
  against the most in its own band: "456 echoes" is full in the first band,
  "624 echoes" in the second.
- `get "/sources?set=fresh"`: "8 source groups are set up and none has been
  scanned yet."; every status "Not scanned yet", every bar empty.
- `get /ja/sources`: "どこに耳を澄ませているか。", "11:00 から失敗", the
  rows' links under `/ja/sources/`.
- `get /sources/google_news`: the breadcrumb "Sources / Where they spread",
  the large tile in the one `<h1>`, the figures "23 echoes" today, "276
  echoes" in the last 14 days, "1 wave", and "Failing since 11:00" in red
  over "last scan 10:00". The strip of the last 48 scans, "44 reported, 0
  late and 4 missed."; one echo of today, linked to its original; one wave.
- `get /sources/official_blogs`: "45 reported, 2 late and 1 missed.", five
  echoes, each "Seeks a second source" or "Part of <wave>, <height>"; three
  waves, "It was the first source, Nov 19." and "It joined as source 2, Nov
  17."; last, "Who is inside", "17 names, read as one source.", from "OpenAI
  news" to "Mozilla blog": two columns at 1440 and 768, one at 1024, 960
  and 390 (columns at least 260px wide, at most two).
- `get "/sources/hackernews?set=fresh"`: "no scan yet", "It has not been
  scanned yet." in the strip's place, no waves band.
- `get /sources/nobody`: 404.
- In a browser, light and dark, at 1440, 1024, 960, 768, 390 and 320 wide:
  no horizontal scrollbar on any of the pages above. At 1440 a row is one
  line: name, bar and number, status. Below 960 the bar and its number move
  under the name, the status beside them or, when it does not fit, under
  them, and every bar keeps one length. A group's figures are four across at
  1440 and two across at 390.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /sources
bun scripts/verify-local.ts get /sources/google_news
bun scripts/verify-local.ts get /sources/official_blogs
bun scripts/verify-local.ts get /ja/sources
bun scripts/verify-local.ts get "/sources?set=fresh"
bun scripts/verify-local.ts get "/sources/hackernews?set=fresh"
bun scripts/verify-local.ts get /sources/nobody
bun scripts/verify-local.ts down
```

**Edges.** The site only reads. Only `official_blogs` and `google_news` on
`busy`, and `hackernews` on `fresh`, have a group page in the fixtures; the
others are 404 there. A problem that began on an earlier day ("Failing since
Nov 18, 23:00"), a paused group, and a group not yet scanned beside scanned
ones are in `apps/web/src/local/sources.test.ts`.
