# Read a topic's page

**What it is.** `/topic/<slug>` is one topic's page (boards 03 and 04).
Today it is its header (#125), the life of the wave (#126), "What happened"
(#127), the clippings, the call and the waves also up (#128), and the
states later in a topic's life: flat, judged and merged into (#151, board
44).

**How to reach it.** `up --fixtures busy`, then a headline, an index row or
any other topic link on the front page; `/zh/topic/<slug>` and
`/ja/topic/<slug>` are the other languages. Not every topic the busy front
page links to has a page in the fixture set.

**Correct looks like:**

- `get /topic/chipmaker-board-founder-ceo` on `busy`: 200. The header is
  the front page's (date strip, masthead) and fills what `get` prints. The
  saved file holds `<main class="page"><section class="TopicHeader"`: the
  breadcrumb "Front page / Founder CEO ousted", "Copy link" and "Get the
  JSON" (`/api/v1/topics/<slug>`, the topic's JSON: `api.md`),
  "Tallest wave right now", the headline as the page's one `<h1>`, the echo
  stack of 12 sheets, 196, "Up 63% in 24 hours." and four cells: "Number 1",
  "6 sources" with one solid dot and five rings, "31 echoes" ("fetched and
  linked below"), "Nov 12, 18:00".
- The same file, after the header: "The clippings", "31 echoes from 6
  independent sources.", six clippings, one per source, from "Hacker News
  front page and Show HN", "9 echoes", "First seen Nov 12, 16:40" to
  "DEV.to top posts", "2 echoes", "First seen Nov 19, 13:40", and a closed
  `<details>` "Read all 31 echoes" with the other 25. Then "Will we be
  right?", a large stub "Due Nov 26" with "Day 7 of 14." and "Test hash
  473c…8cc4, registered Nov 12, 18:00". Last, "Also up right now": 181 and
  171 "New today.", 144 "Down 18% in 24 hours.".
- `get /zh/topic/chipmaker-board-founder-ceo`: the same in Chinese
  ("第 1 名", "6 个来源", "31 条回波", "11月12日 18:00"; "阅读全部 31
  条回波", "我们会说对吗？", "此刻还有这些浪"). The clippings' headlines and
  the test stay in the language they were written in.
- `get /topic/chipmaker-founder-ousted`: merged, so it redirects (301) to
  `/topic/chipmaker-board-founder-ceo`; `get` follows it. So do
  `/zh/topic/chipmaker-founder-ousted` and `/ja/...` (to the same language)
  and any query on them (a QR code's `?utm_source=qr`): old links, share
  cards and QR codes carry this address.
- Merged into (#151): the saved file of `/topic/chipmaker-board-founder-ceo`
  has, right under the breadcrumb line, `<p class="TopicHeader-aside">`
  "Includes “Chipmaker founder ousted”, merged on Nov 14. Its 9 echoes are
  in the clippings below." On `/zh/` "包含“芯片厂创始人出局”，于11月14日并入。…",
  on `/ja/` "「半導体創業者の解任」を11月14日に統合しました。…". The cell
  "Nov 12, 18:00" is the surviving topic's formation; the stub is its call.
- The saved file of `/topic/chipmaker-board-founder-ceo`, after the header:
  "What happened", "Also in 中文 and 日本語." (each language a link), the correction ("Correction, Nov 18 at 09:30") before the summary,
  "Version 3, updated Nov 19 at 14:08.", "A model wrote this summary." with
  "How Breaker Delta works" (`/about#who`, 404 until the about page), and a
  closed `<details>` "Earlier versions of this summary (2)".
- `get /topic/ai-lab-sued-over-agents`: 200. The saved file has the label
  "Unverified" and "We could not confirm this with enough first-hand
  sources." before the summary, which has no drop cap.
- `get /zh/topic/six-banks-offline`: 200. The saved file has the label
  "未读原文" and, before the model line, "没有读原文。".
- `get /topic/retailer-extension-recall` (its summary is withdrawn): 200.
  The saved file has "We withdrew this summary on Nov 19 at 12:20.", then
  "The clippings" with four source headlines and no button to open more; no `WhatHappened-body`, no
  "A model wrote this summary" and no `<details class="WhatHappened-earlier"`.
  The call stays: "Will we be right?" and "Due Dec 1".
- `get /topic/open-weights-quarter-price`: 200. The saved file has "No
  summary yet.", then "The clippings" with seven source headlines, and no
  "A model wrote this summary". It has "Read all 7 echoes", no call (no
  `TicketStub`), and "Also up right now" with sources' own headlines.
- `get /topic/chipmaker-arizona-plant-delay` (flat, #151): under the
  breadcrumb "This wave went flat on Nov 12. The page stays as a record; no
  new echoes are added to it."; the headline and the number in `ink-2` at
  weight 500, the number 142 with "at its peak" under it and no change
  beside it; the four cells "Nov 6, 09:00" "became a wave", "Nov 10" "high
  water, 142", "Nov 12" "went flat", "Nov 20" "verdict due". Everything
  below stays: the life of the wave, "What happened", "Read all 9 echoes",
  a stub "Due Nov 20" on "Day 14 of 14.", one wave also up.
- `get /topic/browser-ships-local-model` (flat, its verdict revised, #151):
  "Were we right?", the stamp "Partial, revised" (#80), the verdict's reason, then "Ruled
  Nov 16, changed Nov 18:" with "Undecided." and its reason struck through
  (`<s>`), then "Revised by the desk on Nov 18." The last cell is "Nov 18"
  "verdict in". On `/zh/` "11月18日由编辑台改判。", on `/ja/`
  "11月18日、デスクが判定を改訂。".
- `get /topic/nope`: 404, the not-found page (#138): the masthead, "This
  wave never formed.", the lifebuoy, and links to the front page and to
  search.
- With no fixtures (`up`, the site reading `content.db`), `get /topic/nope`
  is 404 with the same not-found page, and `get /topic/<slug>` is 200 for each topic
  `up` in `content.db`, saved, not printed.
- In a browser: the two buttons stay together, on the breadcrumb line where
  it has room and under it, filling the line, where it has not. Below 960
  wide they are equally wide. On `/topic/chipmaker-board-founder-ceo` they
  sit on the line at 1440, 960 and 768 and under it at 414 to 320; on
  `/zh/topic/open-weights-quarter-price`, whose breadcrumb is the link
  alone, on the line down to 320; on `/ja/topic/retailer-extension-recall`
  on the line at 414 and 390 and under it at 360 and 320. With a long
  breadcrumb (`/_catalog?theme=light&lang=en&shot=TopicHeader/long`) they
  move under it at 1440 too. Every label is on one line at 320 in all three
  languages, and no button moves or changes width when Copy link's text
  does. Clicking Copy link, or Enter on
  it, puts the page's address (no query, no fragment) on the clipboard and
  the button reads "Copied"; with no `navigator.clipboard` it reads "Not
  copied". With JavaScript off Copy link is not shown and Get the JSON is.
- In a browser: the clippings are in two columns at 1440, 1280 and 768, in
  one at 1024, 960 and 640 to 320; a hovered clipping's shadow is `red` in
  both themes, and Tab shows the focus ring on it. "Read all 31 echoes",
  clicked or with Enter, opens the other 25 and then reads "Show fewer
  echoes"; with JavaScript off a click does the same. The related waves are
  three columns at 1440 and 1280, two and one at 1024, rows below.
- The four cells are two rows of text in one row at 1440 and 960, two to a
  row at 768 and below; cells beside each other have equally tall lines.
  No horizontal scrollbar from 1440 to 320. In the dark theme the headline
  is the dark `ink`. The later states (#151) on
  `/topic/chipmaker-arizona-plant-delay`, `/topic/browser-ships-local-model`
  and `/topic/chipmaker-board-founder-ceo`: no horizontal scrollbar at 1440
  and 390; in the dark theme the line under the breadcrumb is on the dark
  `tint` with an `ink-2` bar, and the faded headline and peak are the dark
  `ink-2`. The echo stack drops in, and stands still with reduced
  motion.
- Under the header, "The life of a wave", a chart. On
  `/topic/chipmaker-board-founder-ceo` at 1440 its labels stand over the
  plot: "became a wave, Nov 12", "new summary, Nov 12", "high water, 205,
  Nov 13", "another topic merged in, Nov 14", "new summary, Nov 16",
  "summary corrected, Nov 18", "new summary, Nov 19". Below 960 they are
  gone and the same seven moments are a list under the chart, each with its
  time. No label overlaps another at 960 to 1440, and no list row or tick
  label another at 320 to 1440, in en, zh and ja; the same holds on
  `/_catalog?theme=light&lang=en&shot=WaveLife/crowded`.
- A wave of one scan (`/topic/open-weights-quarter-price`): one dot, no
  line, "became a wave" in red (it formed today). Flat
  (`/topic/chipmaker-arizona-plant-delay`): "went flat, Nov 12". Withdrawn
  (`/topic/retailer-extension-recall`): "summary withdrawn, Nov 19".
- The accessibility tree of the section is, at 1440 and at 390: the heading
  "The life of a wave", one image whose name is the summary, the list of
  the moments, the table of the heights and the note.
- "What happened" in a browser: Enter on "Earlier versions of this summary"
  unfolds it, and with JavaScript off a click does. On phones the rail is
  above the summary. In the dark theme the drop cap is the dark `ink`.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /topic/chipmaker-board-founder-ceo
bun scripts/verify-local.ts get /zh/topic/chipmaker-board-founder-ceo
bun scripts/verify-local.ts get /topic/chipmaker-founder-ousted
bun scripts/verify-local.ts get /topic/ai-lab-sued-over-agents
bun scripts/verify-local.ts get /zh/topic/six-banks-offline
bun scripts/verify-local.ts get /topic/open-weights-quarter-price
bun scripts/verify-local.ts get /topic/retailer-extension-recall
bun scripts/verify-local.ts get /topic/chipmaker-arizona-plant-delay
bun scripts/verify-local.ts get /topic/browser-ships-local-model
bun scripts/verify-local.ts get /ja/topic/browser-ships-local-model
bun scripts/verify-local.ts get "/ja/topic/chipmaker-founder-ousted?utm_source=qr"
bun scripts/verify-local.ts get /topic/nope
bun scripts/verify-local.ts down
```

**Edges.** A headline is shown in its own language: on `/zh/` a topic with
no Chinese headline keeps its source's, and its breadcrumb is the link
alone when it has no Chinese short title. A topic whose summary is withdrawn
or not there yet is named by its first source's headline alone. The chart's
forming and high water come from the topic's own fields when its annotations
leave them out (`/topic/ai-lab-sued-over-agents` has "high water, 181").
