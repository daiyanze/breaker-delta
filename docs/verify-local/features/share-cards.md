# Get a topic's share card

**What it is.** The image that travels with a shared topic link, 1200x630,
and a tall one, 1080x1920, for phones (#129, boards 05 and 34). The pipeline
draws a card when it is first asked for and stores it under `og/`.

**How to reach it.** `up --fixtures busy`. The page
`/topic/chipmaker-board-founder-ceo` names the landscape card in its `<head>`
and, below 960 wide, has "Save image" under Copy link and Get the JSON.

**Correct looks like:**

- `/og/topic/chipmaker-board-founder-ceo/en-landscape.png`: 200,
  `image/png`, 1200x630: "Breaker Delta", "The 14:00 edition, Nov 19",
  "Tallest wave right now", the headline, 196, "6 sources, 31 echoes", a QR
  code with nothing beside it, the lighthouse and the sea.
- `en-tall.png`: 1080x1920: the icon with no site name, the edition on two
  lines, the same words, "6 sources" and "31 echoes" beside 196 and no line
  about the change.
- `zh-` and `ja-`: the same in Chinese and Japanese. A phone's camera opens
  the topic's page in the card's language from the QR code.
- A second request answers the same bytes, and the data folder holds one
  file per language and orientation under `blobs/og/`.
- `/og/topic/nope/en-landscape.png`, `/og/topic/<slug>/fr-landscape.png` and
  a merged topic's (`chipmaker-founder-ousted`): 404, and nothing is stored.
- The `<head>` of `/zh/topic/chipmaker-board-founder-ceo` has `og:image`
  ending in `/zh-landscape.png`. `/topic/ai-lab-sued-over-agents` has no
  card in the fixtures: no Save image, and its `og:image` is the front
  page's card (`site-cards.md`).
- Started without `--fixtures`, the site has no query layer and every path
  under `/og/` is a 404.

**Check it:** `get` saves text, so a card is read with curl.

```sh
bun scripts/verify-local.ts up --fixtures busy   # prints the site's URL
curl -so /tmp/card.png -w '%{http_code} %{content_type}\n' <site>/og/topic/chipmaker-board-founder-ceo/en-landscape.png
find .verify/*/data/blobs/og -type f
bun scripts/verify-local.ts get /topic/chipmaker-board-founder-ceo
bun scripts/verify-local.ts down
```

**Edges.** The fixture sets hold two topics' cards. A character none of the
card's fonts has is a gap (`docs/adr/0022-share-cards-over-the-binding.md`).
