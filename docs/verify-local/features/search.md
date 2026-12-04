# Search

**What it is.** `/search` (#142) is the search page (boards 26 to 28): a
large search box, one sentence with the counts, filters for each section,
then "Waves", "Echoes" and "Sources" with the matched words marked. When
nothing matches, a telescope, one sentence and two ways out.

**How to reach it.** "Search" in the masthead. The query is in the URL
(`/search?q=chipmaker`), so a search is a plain form GET and its address can
be shared; `&in=waves`, `&in=echoes` or `&in=sources` shows one section.
`/zh/search` and `/ja/search` are the same page in Chinese and Japanese.

**Correct looks like:**

- `get "/search?q=chipmaker"` on `busy`: the title starts with the count, "2
  waves, 31 echoes and 1 source mention “chipmaker” · Search · Breaker
  Delta", and the same sentence is the `role="status"` paragraph under the
  box. The filters read "Everything", "Waves, 2", "Echoes, 31", "Sources,
  1", each a link with its own URL. "Waves" has the up wave first with its
  height, 196, and the flat one after it in ink-2 with a dashed "Went flat"
  tag; "Echoes" shows 3 rows; "Sources" has one tile. "Chipmaker" is in a
  `<mark>` in each title that matched.
- `get "/search?q=chipmaker&in=echoes"`: only the "Echoes" band, "Echoes,
  31" marked current, and "The newest 3 of 31 are listed." under the rows.
- `get "/search?q=quantum%20toaster"`: no counts and no filters; "Nothing
  on the horizon for “quantum toaster”." as the title and the heading, the
  telescope, "See the 16 waves up now" (a button to `/`) and "Browse
  today’s 214 echoes" (a link to `/echoes`).
- `get "/search?q=chipmaker&set=fresh"`, before any run: the same empty
  state with "Go to the front page" and "Browse the echoes".
- `get /search`: the box alone, title "Search · Breaker Delta".
- `get "/zh/search?q=chipmaker"`: "搜索标题、摘要和来源名称", "2 个浪、31
  条回波和 1 个来源提到“chipmaker”。", filters "浪，2", "回波，31".
  `get "/ja/search?q=quantum%20toaster"`: "「quantum toaster」は水平線の
  どこにも見えません。", "いま立っている 16 の波を見る".
- In a browser, light and dark, at 1440, 1024, 960, 768, 390 and 320 wide:
  no horizontal scrollbar. At 1440 the query is in the 84px display type
  with the button at its right; at 390 it is 40px and the button is under
  it. Tab reaches the box, the button, each filter and each row; every one
  is at least the control height.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get "/search?q=chipmaker"
bun scripts/verify-local.ts get "/search?q=chipmaker&in=echoes"
bun scripts/verify-local.ts get "/search?q=quantum%20toaster"
bun scripts/verify-local.ts get /search
bun scripts/verify-local.ts get "/zh/search?q=chipmaker"
bun scripts/verify-local.ts get "/ja/search?q=quantum%20toaster"
bun scripts/verify-local.ts get "/search?q=chipmaker&set=fresh"
bun scripts/verify-local.ts down
```

**Edges.** The site only reads. The page announces the count through the
title and a status paragraph read on load, with no island; it has not been
tried with a screen reader. No fixture has a query with markup in it, an
echo whose address is not a web address, or waves out of height order;
those are in `apps/web/src/local/search.test.ts`.
