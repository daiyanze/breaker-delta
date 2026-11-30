# Read a topic's page

**What it is.** `/topic/<slug>` is one topic's page (boards 03 and 04).
Today it is its header (#125) and "What happened" (#127): the other
sections are #126 and #128.

**How to reach it.** `up --fixtures busy`, then a headline, an index row or
any other topic link on the front page; `/zh/topic/<slug>` and
`/ja/topic/<slug>` are the other languages. Not every topic the busy front
page links to has a page in the fixture set.

**Correct looks like:**

- `get /topic/chipmaker-board-founder-ceo` on `busy`: 200. The header is
  the front page's (date strip, masthead) and fills what `get` prints. The
  saved file holds `<main class="page"><section class="TopicHeader"`: the
  breadcrumb "Front page / Founder CEO ousted", "Copy link" and "Get the
  JSON" (`/api/v1/topics/<slug>`, which #68 will serve: 404 until then),
  "Tallest wave right now", the headline as the page's one `<h1>`, the echo
  stack of 12 sheets, 196, "Up 63% in 24 hours." and four cells: "Number 1",
  "6 sources" with one solid dot and five rings, "31 echoes", "Nov 12,
  18:00".
- `get /zh/topic/chipmaker-board-founder-ceo`: the same in Chinese
  ("第 1 名", "6 个来源", "31 条回波", "11月12日 18:00").
- `get /topic/chipmaker-founder-ousted`: merged, so it redirects (301) to
  `/topic/chipmaker-board-founder-ceo`; `get` follows it.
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
  "The clippings" with four source headlines; no `WhatHappened-body`, no
  "A model wrote this summary" and no `<details class="WhatHappened-earlier"`.
- `get /topic/open-weights-quarter-price`: 200. The saved file has "No
  summary yet.", then "The clippings" with seven source headlines, and no
  "A model wrote this summary".
- `get /topic/chipmaker-arizona-plant-delay` (flat): the headline in
  `ink-2`, "Flat", "since Nov 12, 09:00".
- `get /topic/nope`: 404 "not found".
- With no fixtures, `get /topic/nope` is the placeholder, as `/` is.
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
- The four cells are two rows of text in one row at 1440 and 960, two to a
  row at 768 and below; cells beside each other have equally tall lines.
  No horizontal scrollbar from 1440 to 320. In the dark theme the headline
  is the dark `ink`. The echo stack drops in, and stands still with reduced
  motion.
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
bun scripts/verify-local.ts get /topic/nope
bun scripts/verify-local.ts down
```

**Edges.** A headline is shown in its own language: on `/zh/` a topic with
no Chinese headline keeps its source's, and its breadcrumb is the link
alone when it has no Chinese short title. A topic whose summary is withdrawn
or not there yet is named by its first source's headline alone.
