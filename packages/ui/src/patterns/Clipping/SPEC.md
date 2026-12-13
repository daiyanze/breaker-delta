# Clipping

## Purpose

One echo as a newspaper clipping (#128): its source's tile and name, the
number of echoes that source has, the source's own headline, and when it
was first seen. The whole clipping is the link to the original. Used in
`Clippings` on the topic page. Not an island; the `SourceTile` in it is one
only when it is given a favicon.

## Design

- `design/system/components/Clipping/README.md`, boards 03
  (`design/boards/Topic2.dc.html`) and 04
  (`design/boards/Topic2Mobile.dc.html`).
- Tokens: `ink`, `ink-2`, `paper`, `red`, `rule-thin`, `radius-none`,
  `shadow-clip`, `space-2` to `space-5`, the `clip-headline` and `small`
  type styles. From `src/tokens/supplement.ts`: `CLIPPINGS.shadow`, the
  shadow token's offsets, for the same shadow in `red` on hover.
- The keyboard's focus shows the page's one focus ring (`styles/base.css`).
- Departures from the boards, where a token names the role: the headline is
  `clip-headline` (24px) on phones too (board 04: 20px; the token has no
  phone size), and the padding is `space-5` on desktop and `space-4` on
  phones, which those tokens' usage gives to cards (boards: 18px 20px and
  14px 16px). The gap between the tile and the name is `SourceTile`'s.
- A word or an address too wide for the clipping breaks inside it; words
  that fit a line do not break.

## Props

- `href`: the echo's own address, mapped by code from the stored echo. Left
  out when it is not a web address: the clipping is then not a link.
- `source`: the `SourceTile`'s props. Solid where the story started.
- `count`: "9 echoes", finished text; the page gives it to a source's first
  clipping only.
- `title`: the source's own words with their language (BCP 47).
- `seen`: "First seen Nov 12, 16:40", finished text, and its instant.
- `thumb`: the echo's news image as a small 16:9 thumbnail across the top
  (ADR 0031), hotlinked with no referrer, lazily; no picture under it, so
  one that fails to load is a plain `tint` block. The page gives it on the
  first screen only.

## States

- `default`: board 03's first clipping, solid tile and count.
- `later`: a later source's echo, outlined tile, no count.
- `no-link`: no address to link to, so no hover.
- `long`: a long source name with an address in it, a four-digit count, a
  title with a word and an address wider than a phone.
- `zh`, `ja`: a source, a count and a title in each language.
- `thumb`, `thumb-broken`: a thumbnail, and one that fails to load.

## Do not

- Rewrite, translate or shorten `title`.
- Pass a model-written address or source name.
- Turn a clipping by hand: `Clippings` does, by its place in the list.
