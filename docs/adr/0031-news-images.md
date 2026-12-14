# 0031 News images

Date: 2026-12-13. Status: proposed (agent); the owner accepts it by merging.

## Goal

The front page and topic pages are text and numbers only. The owner wants
news images on them, as far as copyright allows (front page review,
2026-12-12: "考虑追加新闻图片，如果版权问题过的去的话"). This record says
which images may be shown, where they come from, where they appear, what
shows when there is none, and how an instance turns them off.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Add news images | owner, 2026-12-12 and 2026-12-13, in the project threads |
| Density B: the lead, the second and third stories of the front page, the topic page, and the clippings; nowhere else (section 4) | owner, 2026-12-13, on the agent's mockups A, B, C (chose B, the agent's recommendation) |
| Hotlink the publisher's preview image; store no copy (section 3) | owner, 2026-12-13, on the agent's options (chose hotlink over a resized copy in R2, the agent's recommendation) |
| `newsImages` is off by default for a new instance; the owner turns it on for the official beat (section 7) | owner, 2026-12-13, same card |
| Everything else below | agent's proposal, not reviewed |

## Decision

### 1. Only the publisher's own preview image

An echo's image is one of two things the publisher itself offers for
previews, and nothing else:

1. From the feed: `media:thumbnail`, `media:content` with an image `medium`
   or type, or an `enclosure` whose type is `image/*`.
2. From the page's head, read by the enrich step's existing fetch
   (`apps/pipeline/src/sources/page.ts`), which today drops the head:
   `og:image`, else `twitter:image`.

No image is taken from an article's body, and no page is fetched for an
image alone. An echo whose page the enrich step does not read keeps the
feed's image or none.

### 2. The publisher's wishes are followed

- A page whose robots meta tag or `X-Robots-Tag` says `noimageindex` or
  `max-image-preview:none` gives no image
  ([Google's definitions](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag)).
- A fetch group can be turned off (`newsImagesOffGroups`, section 7).
- A topic's image can be hidden from the desk (section 6).
- An image the browser cannot load (removed, or refused to other sites) is
  not worked around: the fallback shows instead (section 5).

### 3. Hotlinked, never copied

The content database stores the image's address and, when known, its width
and height. The image is never downloaded into the blob store, resized or
re-served. The page's `<img>` loads it from the publisher with
`referrerpolicy="no-referrer"`. When the publisher removes or moves it, it
is gone from our pages too.

The address is accepted only when code finds it valid: `https:`, a public
host by the same `isPublicHost` rule as page fetches, at most 2,048
characters, a relative address resolved against the echo's URL. It is
fetched content (invariant 6): it never reaches a model, and it is only
ever written into an attribute by the renderer, which escapes it. The pipeline may send one
`HEAD` request per image to check that it is an image of at most 5 MB,
within a budget from settings.

### 4. Where images appear

| Place | Image | Size |
| --- | --- | --- |
| Front page, lead | between the headline and the height | column width, 16:9 |
| Front page, second and third stories | above the height number | half column, 16:9 |
| Front page, fourth story on; index; latest changes; news box | none | |
| Topic page, "What happened" | in the rail under its heading | rail width, 16:9 |
| Topic page, clippings | the echo's own image, if any | small thumbnail |
| `/waves`, fading notices, back issues, mail | none | |
| Our own share card (`og:image`) | never a publisher's image | |

A wave's image is chosen by code (invariant 1): the earliest echo with an
image in the fetch group where the story started, else in the next group
in the same order the clippings use. Each image carries a line under it
with the publisher's host, taken by code from the echo's URL (invariant 2),
linking to that echo. Images are scaled and cropped to their frame and
nothing more: no filter, tint or text over them.

### 5. With no image: the wave's own picture

Where section 4 puts an image and the wave has none (no image found,
hidden, or failing to load), the frame shows a picture drawn by code: sky,
sun, four layers of sea whose swell follows the wave's height, and a small
lighthouse, shaped by the topic's slug so a topic always gets the same
picture. Its colours are tokens, so the light theme draws a day sea and the
dark theme a night sea. Its line says it is our picture, not the source's.
The real image is drawn over it, so an image that fails to load leaves the
picture showing, with no script. Clippings get no fallback.

### 6. Taking an image down

The desk's topic page gets "Hide image". It appends a row to a new table,
`image_hides` (topic, time, who); hiding again or showing again is a new
row (invariant 4). The about page says how a publisher asks for removal.

### 7. Settings (invariant 9)

- `newsImages`: on or off for the whole instance. Default off. Off, the
  pages are as before (no frame, no picture) and the pipeline extracts no
  images.
- `newsImagesOffGroups`: fetch groups whose images are never used.
- The `HEAD` check's budget per run.

### 8. Privacy and the content security policy

A hotlinked image tells its publisher the reader's IP address. The privacy
text says so. The site's `img-src` gains `https:` when `newsImages` is on.

### 9. Weight

Only the lead's image loads at once (`fetchpriority="high"`); the others
are `loading="lazy"` and `decoding="async"`. Every frame has a fixed
aspect ratio and the image its `width` and `height`, so nothing moves when
it arrives. Clippings hidden under "more" get no image. Whether originals
are too heavy on phones is measured after release, not assumed.

## Consequences

- Read contracts (`packages/contracts`): an `ImageSchema` (`url`, `host`,
  `width`, `height`), nullable `image` on `RankRow`, `TopicPage` and
  `EchoItem`, and the settings above with their defaults.
- A migration adds `image_url`, `image_width`, `image_height` to `echoes`
  (all nullable) and the table `image_hides`.
- `@bd/ui` gets two components, `NewsImage` (frame, credit line, fallback
  underneath) and `WaveArt` (the picture of section 5).
- Fixtures use pictures drawn for the project, never real news images.
- An instance's operator carries the legal judgement for their own
  instance; the default keeps it off until they decide.

## Shapes considered

- **A resized copy in R2.** Faster, steadier, and no reader IP reaches the
  publisher, but it is a reproduction we serve, and a takedown needs a
  delete. Not chosen (owner).
- **Images from the article body or a search API.** Not offered by the
  publisher for previews. Not chosen.
- **Model-picked or model-drawn images.** Against invariants 1 and 2, and
  a drawn image could pass for a news photo. Not chosen.
- **Images in every list.** Mockups A and C, and thumbnails on `/waves`:
  the headline size that follows the wave's height stops carrying the page,
  and half the rows show the same fallback. Not chosen.
- **Mail.** Left for later: mail clients load remote images unevenly.

The legal basis, for the record (not legal advice): Japan's Copyright Act
article 47-5 allows minor use, thumbnails included, by search and
aggregation services under conditions; in the United States, *Perfect 10
v. Amazon* (9th Cir. 2007) held search thumbnails fair use and inline
linking not a display by the linker; in the EU, *VG Bild-Kunst* (C-392/19,
2021) requires authorisation where a publisher's technical measures against
embedding are circumvented, and press publishers have a related right
(Directive 2019/790, article 15). The owner is advised to have counsel
check the EU position before turning images on for EU readers.

## Amendment (2026-12-14): removal notice on the terms page

The owner's decision, 2026-12-14 ("可以", asked whether the notice may stay
where #636 put it): where section 6 says "The about page says how a
publisher asks for removal", read: the terms page. Its "News images"
section, shown only while `newsImages` is on, says how a publisher asks
for removal and gives the corrections address when one is set.
