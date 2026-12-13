# NewsImage

## Purpose

A news image in its frame (ADR 0031): the publisher's preview image for a
wave, or the wave's own picture when it has none, in a 16:9 frame with a
line that credits it. Used by the front page's lead and its second and
third stories and by the topic page's "What happened" rail (`apps/web`).
Not an island.

## Design

- `design/system/components/NewsImage/README.md`: from ADR 0031 and the
  mockups the owner chose (density B, 2026-12-13). Not on the boards.
- `design/system/components/WaveArt/README.md` for the picture.
- Tokens: the frame is `tint` behind the picture, square corners
  (`radius-none`), no border; `space-1` between the frame and the credit;
  the credit is the `small` type in `ink-2`, its link `blue` on hover and
  at least `control-min-height` high. No value of its own but the 16:9
  ratio the ADR sets.

## Props

- `image`: `src`, `width`, `height` of the publisher's image, as the
  pipeline checked it; left out when the wave has none or it is hidden.
- `art`: the `WaveArt` props: `seed` (the topic's slug) and `swell`.
- `credit`: finished text, and `href` to the echo the image came from;
  no `href` for our own picture.
- `eager`: the frame is on the first screen; the image loads at once.

## States

- `default`: an image (a picture drawn for the project, never a real news
  image), loaded at once.
- `art`, `calm`, `rough`: no image; the picture at three swells.
- `broken`: an image that fails to load; the picture shows.
- `tall`: a portrait image, cropped to the frame.
- `long`: a long host in the credit.
- `zh`, `ja`: each language's credit.

## Do not

- Put text, a tint or a filter over the image: the ADR allows scaling and
  cropping only.
- Copy the image or pass it through our own servers: it is hotlinked, with
  no referrer.
- Give the image an alt text of our own: we do not know what it shows; the
  headline beside it says what the story is.
- Use it for the clippings' thumbnails: they have no picture under them.
