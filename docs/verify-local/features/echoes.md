# Read every echo of the day

**What it is.** `/echoes` (#135) is the Echoes page (boards 13 and 14):
the header ("Every echo.") with a filter per kind of source, "Classifieds"
with a box per echo not yet in a wave, each linking to its own URL at its
source, and "Already in a wave" with a row per echo that is, each linking
to its wave's topic page. Each list shows its first screen (11 boxes, 4
rows) and folds the rest under "Show N more".

**How to reach it.** "Echoes" in the masthead, or "Read all N echoes" under
the front page's classifieds. `/zh/echoes` and `/ja/echoes` are the same
page in Chinese and Japanese (`languages.md`).

**Correct looks like:**

- `get /echoes` on `busy`: "Every echo.", "All 214 from today are here";
  the filters "All sources" (current), "Lab blogs", "Code hosts",
  "Forums", "Key accounts", "Press", "News search". "171 of today’s echoes
  are not in a wave yet, each seeking another source."; 11 boxes (9
  plain, one sun, one inverse) and the site's own box; no "Show N more",
  since the fixture holds 11 of the 171. "43 of today’s echoes belong to a
  wave."; 4 rows, each `<a class="WaveEchoes-row" href="/topic/<slug>">`,
  the first "Hacker News front page and Show HN", "13:40", "Board will not
  bring the founder back", "part of Founder CEO ousted", `196`.
- Each row's `/topic/<slug>` is 200 (`get /topic/chipmaker-board-founder-ceo`).
- A source's tile is the same markup in both halves: small, outline, the
  icon of its group's category.
- `get "/echoes?source=forum"`: "Forums" is current; "4 of today’s echoes
  are not in a wave yet"; "One of today’s echoes belongs to a wave." The
  header still counts 214. Each filter keeps the rest of the query
  (`?set=busy&source=forum`).
- `get "/echoes?source=papers"` (no paper today): "Papers" is current,
  "No echo is waiting for another source." and "No echo of today is in a
  wave yet." A value that is no category (`?source=nope`) shows all.
- `get "/echoes?set=fresh"`: "None has come in today yet", both empty
  sentences, the site's own box, no note.
- `get /zh/echoes`: "属于「创始人 CEO 出局」", and "属于一个浪" for a wave
  with no Chinese short title; `/ja/echoes`: "「創業者 CEO 解任」の一部",
  "ある波の一部". Rows link to `/zh/topic/<slug>` and `/ja/topic/<slug>`.
- `get /echoes/`: 404.
- In a browser, light and dark, at 1440, 1024, 960, 768, 390 and 320 wide:
  no horizontal scrollbar. At 1440 a row is one line (source and time,
  title, wave and height at the right); at 1024 and 960 the wave and
  height go under the title, at the right, the height still ending the
  row; below 960 it is three lines: the source with its
  time, the title, then the wave with its height, as on board 14.
- "Show N more" opened with Enter shows the rest and reads "Show fewer";
  the same with JavaScript off (`/_catalog`, `Classifieds` `echoes` and
  `open`, `WaveEchoes` `folded` and `open`).

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /echoes
bun scripts/verify-local.ts get "/echoes?source=forum"
bun scripts/verify-local.ts get "/echoes?source=papers"
bun scripts/verify-local.ts get "/echoes?set=fresh"
bun scripts/verify-local.ts get /zh/echoes
bun scripts/verify-local.ts get /topic/chipmaker-board-founder-ceo
bun scripts/verify-local.ts down
```

**Edges.** The site only reads. The read contract filters nothing, so the
page filters by the group's category. No fixture set has more than 11
echoes not in a wave or 4 in one; the folds on the page are in
`apps/web/src/local/echoes.test.ts`, with the rest of the page.
