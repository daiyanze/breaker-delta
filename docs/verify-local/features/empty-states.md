# See the front page with nothing, or little, to show

**What it is.** What a fresh install shows before and just after the first
scan, and on a quiet day (#137, boards 17 to 19). Before the first scan the
front page is one paragraph, the `EmptyState`: what is missing, when the
first scan runs, and one button. On a calm day where the tide table is left
out, a "Quiet seas" band says so in its place. A site whose last scan is
older than it keeps editions says when the last scan was, never that a first
scan is coming. Nowhere does the page show a count of 0.

**How to reach it.** `up --fixtures fresh` (never scanned) or `up --fixtures
quiet` (two waves up); `?set=` picks the other set per request. A scan with
no wave, and a stopped site, have no fixture set: their pages are checked by
`apps/web/src/local/empty.test.ts` (`bun run check`), which changes the
fixture's edition and site meta.

**Correct looks like:**

- `get /` on `fresh`: `<main>` holds only `<section class="EmptyState">`,
  the heading "No waves yet.", "The first scan runs at 15:00." (the set's
  `nextRunAt`, 15:00 in Tokyo) and one link, `<a class="Button"
  href="/sources">Check the sources</a>`, then the sunrise, `<svg
  class="EmptyState-sunrise"` named "A calm sea at sunrise with a small
  sailboat" (boards 17 and 18). The strip: "Sea state: flat.",
  "No waves yet", "first scan at 15:00". No standalone 0 anywhere between
  the strip and the footer.
- `get /zh/` and `get /ja/` on `fresh`: the same in Chinese ("还没有浪。",
  "第一次扫描在 15:00", the button to `/zh/sources`) and Japanese
  ("まだ波はありません。", "最初のスキャンは 15:00", `/ja/sources`).
- `get "/?set=quiet"`: the front band with its two headlines and the index,
  then `<h2 id="band-quiet" class="Band-name">Quiet seas</h2>` and "2 waves
  are up. The tide table is left out until 2 or more form in a day.", then
  the fading notices. No tide table band. One sunset on the page, the fading
  notices' ("The sun setting over a flat sea"): board 19 also draws it under
  "Quiet seas", but the EmptyState README forbids using a drawing twice.
- `get /` on `busy`: no "Quiet seas" band.
- In a browser, `fresh` at 1440 and 390 wide, light and dark: the title in
  the italic section style, the text in `ink-2`, the button under it, a thin
  rule above, the sunrise across the content width under it, no horizontal
  scrollbar.

**Commands:**

```sh
bun scripts/verify-local.ts up --fixtures fresh
bun scripts/verify-local.ts get /
bun scripts/verify-local.ts get /zh/
bun scripts/verify-local.ts get /ja/
bun scripts/verify-local.ts get "/?set=quiet"
bun scripts/verify-local.ts get "/?set=busy"
bun scripts/verify-local.ts down
```
