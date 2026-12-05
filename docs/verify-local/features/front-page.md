# Read the front page

**What it is.** `/` is the front page (ADR 0015), built from the read
contracts only: the latest edition, its ranking and the classifieds. The
site reads the content database the pipeline writes (ADR 0021, #327): the
placeholder only while there is no database (no file yet, or a Worker with
no `DB`), the fresh page on an empty one, the last finished run after that.

**How to reach it.** `up` makes the site read the instance's own
`content.db`, which its first run fills. `up --fixtures <set>` makes the
site read a fixture set instead; `?set=` picks another set per request. Each language is its own
page: `/` is English, `/zh/` and `/ja/` the others (`languages.md`).

**Correct looks like:**

- `up` (no fixtures), after the first run (`get /health --pipeline` shows
  `lastRun` `done`), `get /`: 200, printed as a status only (the instance
  reads real-shaped data). Its saved file has no "2.0 scaffold" (`grep -c
  '2.0 scaffold'` prints 0), no "Fixture data." note, and links to
  `/topic/<slug>` for the topics `up` in `content.db` (`sql "SELECT slug
  FROM topics WHERE state = 'up'"`). The fixture note shows only over a
  fixture set.
- `up --fixtures busy`, `get /`: the date strip first (#109): "Thursday,
  November 19, 2026", "No. 323. Sea state: choppy.", "16 waves up", "5 new
  today, scanned 14:00", then the language menu, the theme switch and the
  search entry. In the saved file: "The ... edition. Sea state: ...", an
  ordered list of topics linking to `/topic/<slug>`, and the Classifieds
  boxes.
- `get "/?set=fresh"`: the strip with "Sea state: flat.", "No waves yet"
  and "first scan at 15:00"; the empty state (`empty-states.md`, #137).
- `get /zh/` on `busy`: the strip reads "2026年11月19日 星期四" and
  "第 323 期。海况：有浪。"; `/ja/`: "2026年11月19日（木）" and
  "第323号。海況：波あり。".
- The newsstand (#116), the first thing in `<main>` on `busy`: `<section
  class="Newsstand">` with the sign "The 14:00 edition", 12 papers newest
  first in the markup (14:00 to 02:00, no 03:00, which was missed), each
  `<a class="EditionPaper" href="/edition/<slot>">` with the bars of that
  run's three tallest waves, and the `NextEdition` island with "15:00".
  `get /edition/20261119T0200`: the front page of 11:00 ("The 11:00
  edition", "scanned 11:00"), that paper with `aria-current`, and "Back to
  the latest edition" to `/`; `/zh/edition/20261119T0200` the same in
  Chinese, back to `/zh/`. `/edition/20261119T0500` is the latest: no way
  back. The set holds only those two editions: any other paper, and `get
  /edition/nope`, is a 404. `?set=fresh`: no newsstand. On a database an
  edition's page answers while its day is among the last `editionDays` days,
  then 404. In a browser: the countdown counts by the browser's clock
  ("due now" once the time has come, as with the sets' dates in the past)
  and is absent with JavaScript off; 12 papers show at 1440, 11 at 1280, 8
  at 768, 7 at 960, 3 at 390, 2 at 375 and 320 (the Earlier pile takes the
  row's left end, #117), the oldest hidden first and no two boxes meeting,
  the pile's included; a hovered paper rises 5px; no horizontal
  scrollbar.
- The Earlier pile and the Back issues drawer (#117), after the counter:
  `<details class="BackIssues">`, closed, its pile "Earlier" and "7 days".
  Inside, the days that have an edition among the offered ones (`busy`:
  "Today", "Wed 18" ... "Fri 13", each `/?day=<day>#back-issues`, "Today"
  current) and one place per slot of the day: 14 papers (`<a
  class="EditionPaper">`, 14:00 with `aria-current`), the missed 03:00 an
  empty place ("03:00", "not printed" read out) and 15:00 to 23:00 dashed
  "not yet". `get "/?day=2026-11-19"`: the same drawer `open`; a day that
  is not offered, or that the set has no list for (`busy` has only Nov
  19's), leaves it closed on the day of the edition shown. On
  `/edition/<slot>` the days link to that page with `?day=`. In a browser:
  the pile opens and shuts the drawer with a slide (none with reduced
  motion), by click and by Enter; Escape and Close shut it and the focus is
  on the pile again; with JavaScript off it opens and shuts by the pile, its
  days and papers are links, and there is no Close button. Five places to a
  row below 960 wide, twelve at 1280 and 1440; no horizontal scrollbar.
- Delta the cat on the newsstand's roof (#118), in `<div
  class="Newsstand-cat">` after the sign (and the way back): `<bd-island
  name="NewsstandCat">` around `<span class="NewsstandCat"
  data-state="asleep" aria-hidden="true">` with three Mascot drawings
  (`napping`, `half-awake`, `standing`), no link, button or tab stop. In a
  browser: lying with its eyes shut, its tail flicking every 7 s; a click
  half opens its eyes and wags the tail for 1.8 s; a double click (or a
  double tap) stands it up and it jumps behind the awning, gone (no pixel of
  it in the roof, measured against the page with the cat removed), and
  back 5 s after the double click, lying asleep again. With reduced motion
  nothing in its box changes, clicks included; with JavaScript off it lies
  there, its tail flicking (CSS). It is drawn only where the roof has room
  for all of it beside the sign: in English from 390 wide on `/` and from
  768 on an older edition (where "Latest" stands beside the sign), in
  Chinese and Japanese from 320 on `/` and 375 on an older edition. The
  sign stays on one line and the paper counts above do not change.
- On `busy`, a "Fading notices" band (#122) between the front page and
  the classifieds: one `<article class="Notice">` per wave in the
  edition's `ebb.notices`, each "A wave since Nov 13. Peaked at 188.
  Survived by 22 echoes." and "Now 144, down 18% in 24 hours" from the
  data, its title linking to `/topic/<slug>`; in the rail "Read the 1
  that went flat" (`/changes?type=went_flat`) and a sunset. On `/zh/` and
  `/ja/` the sentence is the same pattern in that language ("11月13日成浪。
  最高 188。身后留下 22 条回波。"). In a browser: the ripple drifts (none
  with reduced motion); three notices to a row at 1440 wide, two at 390;
  no horizontal scrollbar. An edition with no notice: the band is its name
  and "No wave is going out." (`apps/web/src/local/pages.test.ts`; no
  fixture set has one).
- The "Were we right?" band (#123), between the fading notices
  and the Classifieds: its name on `sun`, then on `busy` a ticket stub per test
  coming due ("Due Nov 26", "Day 7 of 14") and per recent verdict ("Hit",
  "Partial", "Confirmed Nov 19"), each linking to its topic, and the link
  "Open the track record" to `/record` (`/zh/record`, `/ja/record`;
  `record.md`). On `quiet`, with no stub, the note ends "No
  verdicts yet." and the band says "The first test comes due on Nov 26.";
  it is never blank. In a browser at 1440 the link sits under the note in
  the rail; at 390 the stubs are one column and the link follows them.
- The Classifieds (#124), last before the footer: on `busy` 12 boxes
  (`<a class="ClassifiedAd">`), one for each of the edition's 11
  `classifieds.items` and the site's own ad last. An echo's box goes to its
  URL and has a source icon, the source and the time ("Hacker News front
  page and Show HN, 13:42"), the source's own title and "Seeks a second
  source."; the second box is on `sun` and the fourth inverted, each with
  its own line; the last is a dashed "Your source here." to `/about#own`.
  In the rail the note, "Read all 214 echoes" to `/echoes` (that page
  comes with #135) and a message in a bottle. On `/zh/` and `/ja/` the
  titles are the same, the rest is in that language. `?set=quiet`: 7 boxes (6 echoes and the own ad)
  and "Read all 16 echoes". In a browser: three columns at 1440, two at
  1100, 960, 600 and 390, one at 320, no horizontal scrollbar; below 960
  the bottle is right of the name and the link follows the boxes; the
  bottle bobs every 4 seconds and stands still with reduced motion. An
  edition with no such echo: one sentence and the link
  (`apps/web/src/local/pages.test.ts`; no fixture set has one).
- `get /ja/` on `busy`: `<html lang="ja">`, Japanese headlines where
  the set has them, the source's own headline elsewhere.
- `get "/ja/?set=quiet"` (English only): redirected to `/?set=quiet`,
  `lang="en"`.
- `get "/?set=nope"`: 404 "unknown fixture set". Any path other than `/`,
  `/edition/<slot>` and `/record` (and their language versions, `languages.md`), a topic's page
  (`topic-page.md`), `/health`, `/_catalog` (`catalog.md`) and the files under
  `/fonts/`, `/icons/` and `/client/`:
  404.
- `get /client/ui.css`: 200 `text/css`, starting with
  `@layer tokens, base, primitives, patterns;`. Every page links it; no
  page holds a `<style>` (#270).
- Every page is rendered by Preact on the server (#271): one line of HTML,
  each section a `<section class="Band" aria-labelledby="band-<id>">`, and
  text escaped by the renderer (`&lt;`, `&amp;`, `&quot;` in attributes).
- In a browser, the page follows the system's light or dark theme;
  `document.documentElement.dataset.theme = "dark"` (or `"light"`) set by
  hand overrides it: `getComputedStyle(document.documentElement)`
  gives the `paper` and `ink` colours of that theme.
- Every page's head holds the constant theme script and
  `<script type="module" src="/client/loader.js">` (#272). `get
  /client/loader.js` and `get /client/ThemeSwitch.island.js`: 200
  `text/javascript`.
- Every page's header holds the masthead (#110), `<div class="Masthead">`:
  the round mark and the `siteName` setting ("Breaker Delta" by default and in
  the fixtures) as one link home (the front page's
  `<h1>`), the navigation (Front page, Changes, Echoes, Track record,
  Sources, About; the front page's item with `aria-current="page"`), on
  `/zh/` and `/ja/` in that language with `/zh/…` and `/ja/…` links, then
  the wave line. On the front page of a fixture set the header opens with
  the date strip (#109), `<header class="page"><div class="DateStrip">`,
  and the masthead follows it in the same header; the placeholder's header
  is the masthead alone. `get` prints a page only when the instance reads
  fixtures (README, "Fetched content stays out of the session"), and
  `preview` shortens the masthead to `<!-- masthead -->` and keeps the
  strip: on `busy` the strip alone fills the 2000 characters (they end
  inside the theme switch), and the saved file, read through `preview` with
  no limit, has `…</div></div><!-- masthead --></header><main
  class="page">`. A site with no database (a Worker with no `DB`) serves the
  placeholder, whose header is `<header class="page"><!-- masthead
  --></header>` through `preview`. In a browser at 1440: the navigation at the wordmark's
  right, a red line under "Front page", a boat sailing the wave. At 390: a
  "Sections" button that opens the same links. With reduced motion on, the
  wave and the boat stand still.
- The date strip's controls hold the theme switch island (#105), once on
  the page, after the language menu and before the search entry; the
  masthead has no row of tools on the front page.
  `<bd-island name="ThemeSwitch" props="…"><button class="ThemeSwitch">`:
  a 44px square with a 1px outline and a half-filled circle (boards 01 and
  02), named "Switch to dark mode" in the light theme and "Switch to light
  mode" in the dark one (the other name has `display: none`); on `/zh/`
  and `/ja/` both names are in that language, from the string tables.
  In a browser: clicking it flips `data-theme` on `<html>` and stores the
  choice under `localStorage["bd-theme"]`; a reload keeps it, and the
  theme script sets `data-theme` before the first paint, so the other
  theme never shows first. The network list then has `loader.js`,
  `ThemeSwitch.island.js` and the `chunk-*.js` files (Preact).
- `--sun` computes to the same colour in both themes. At 1440 and 390
  wide, `document.documentElement.scrollWidth` equals the window's
  `innerWidth`: no horizontal scrollbar.
- The tide table (#121), on `busy` after the front band: `<h2
  id="band-tide">Tide table</h2>`, a chart `<svg class="TideTable-svg"
  role="img" aria-label="5 stories became waves today, between 08:00 and
  14:00.">` with five red dots, and under it an `<ol>` of the same five
  waves, latest first, each linking to `/topic/<slug>`. On `/zh/` and
  `/ja/` its text is in that language ("潮汐表", "满潮 09:30"). Not on
  `quiet` (one new wave, board 19) or `fresh`. In a browser: the sea
  rises from the waterline over 1.2 seconds on load, its surface one smooth
  curve; at 1440, 1000 and 390 wide no horizontal scrollbar, and the
  labels keep their size (heights on the chart and the 03:00, 09:00, ...
  labels from the two-column width only).
- The front page ends with the footer (#111), `</main><footer
  class="Footer">`: on `busy`, which sends email, the subscribe form
  ("One email a day, with the new waves.", posting to `/subscribe`);
  on `?set=fresh` and `?set=quiet` no form, as the site sends no email.
  Then four links (three to `/about#height`, `#own`, `#open`, one to the
  repository), the lighthouse drawing and the bar "Breaker Delta is open
  source."; on `/zh/` and `/ja/` in that language. In a browser: the waves
  drift and loop without a gap, the beam sweeps without being cut at the
  top; under reduced motion nothing moves. At 390 wide only the drawing's
  right half shows (the lighthouse and the boat's side) and the links sit
  two to a row with their short labels. In the dark theme the rock and the
  front wave are darker than the page.
- The placeholder (a site with no database) has no island: its network
  list holds `loader.js` and no other JavaScript.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /
bun scripts/verify-local.ts get /ja/
bun scripts/verify-local.ts get "/?set=fresh"
bun scripts/verify-local.ts get "/?set=nope"
bun scripts/verify-local.ts down
```

**Edges.** The site only reads. It never writes the database, so no `sql`
check changes after a `get`.
