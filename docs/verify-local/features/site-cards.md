# Get the site's own share cards

**What it is.** The images that travel with a link to a page that is not a
topic's (#154, board 47): the front page's and an About card (the track
record's went with the page, ADR 0033), 1200x630, one set per language. The pipeline draws each when it is
first asked for and stores it under `og/site/`, as it does a topic's card
(`share-cards.md`).

**How to reach it.** `up --fixtures busy`. Every page names one card in its
`<head>` (`og:image`, `twitter:card` `summary_large_image`): the front page and the
changes, echoes, sources and search pages name the front page's (board 47),
and so does an edition (the agent's choice, for the owner: the board's
catch-all, "any page without a card of its own", would give it the About
card);
every other page names the About card, a topic with no card of its own
included. A topic with a card of its own names that one instead.

**Correct looks like:**

- `/og/site/front/en.png`: 200, `image/png`, 1200x630: "Breaker Delta",
  "The 14:00 edition, Nov 19", 16, "waves up", "5 new today" on a yellow
  badge, then the three tallest waves with their heights (196 in red) and
  headlines, one or two lines each, cut with an ellipsis; the lighthouse and
  the sea; no QR code.
- `/og/site/about/en.png`: the site's address on the right, "News, measured
  as waves." and one line on what an echo and a wave are.
- `zh` and `ja`: the same in Chinese and Japanese.
- A second request answers the same bytes; the data folder holds one file
  per card and language under `blobs/og/site/`.
- `/og/site/front/fr.png`, `/og/site/front/en-landscape.png`,
  `/og/site/privacy/en.png` and `/og/site/track_record/en.png`: 404, and
  nothing is stored.
- The `<head>` of `/` has `og:image` ending in `/og/site/front/en.png`,
  `/zh/` in `/front/zh.png`,
  `/topic/ai-lab-sued-over-agents` (no card of its own) in
  `/about/en.png`, and `/zh/topic/chipmaker-board-founder-ceo` in
  `/og/topic/chipmaker-board-founder-ceo/zh-landscape.png`.
- Started without `--fixtures`, no page names an image and every path under
  `/og/` is a 404.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy   # prints the site's URL
curl -so /tmp/front.png -w '%{http_code} %{content_type}\n' <site>/og/site/front/en.png
curl -so /tmp/about.png -w '%{http_code} %{content_type}\n' <site>/og/site/about/ja.png
find .verify/*/data/blobs/og/site -type f
bun scripts/verify-local.ts get /
bun scripts/verify-local.ts down
```

**Edges.** Drawn in the light theme only, as a topic's card is. A character
none of the card's fonts has is a gap
(`docs/adr/0022-share-cards-over-the-binding.md`). The About card's address
is the one the request came in on; the front page's card is not drawn
again for another address.
