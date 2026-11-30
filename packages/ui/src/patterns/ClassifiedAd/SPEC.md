# ClassifiedAd

## Purpose

One classified (#124): an echo that has one source so far, in a framed box
that is one link to the echo at its source. It holds the source tile with
the source's name and time, the source's own title and one line. Used by
`Classifieds`, the front page's section. Not an island.

## Design

- `design/system/components/ClassifiedAd/README.md`; boards 01
  (`design/boards/Front2.dc.html`) and 02 (`design/boards/FrontMobile.dc.html`),
  section "Classifieds".
- Tokens: `ink`, `ink-2`, `paper`, `sun`, `on-sun`, `blue`, `rule-thin`,
  `radius-none`, `space-1`, `space-3`, `space-4`, the type styles
  `clip-headline`, `small`, `body` and `section` (the italic of `own`).
- From `src/tokens/supplement.ts`: `CLASSIFIED` (the `sun` title's 26px and
  800 from the README; the phone titles' 18px and 21px from board 02, since
  the type scale has no phone size for them); `CONTROL` (the least height);
  `CJK` (the weight in place of italic).
- Departures from the boards, where the design system decides: titles are
  `clip-headline`, 24px at weight 600, which `tokens.json` names for
  classifieds (board 01 and the preview: 20px, the inverse one 22 and 21px
  at 700), and every title has its line height (the boards set the filled
  ones tighter). On phones the inverse title is the plain one's 18px at
  weight 600 (board 02: 19px at 700). The padding is `space-3` and, at the sides on desktop,
  `space-4` (board 01: 14px and 16px).
- A hovered plain or `own` box turns `blue`, as the boards' links do; a
  filled box underlines its title instead.

## Props

- `href`: where the box goes; the echo's own URL, mapped by code.
- `source`: `name`, the source's name and time as one finished text, and
  `kind`, its generic icon (`kindOf`). Left out in `own`.
- `title`: the source's own title, word for word, with its language. In
  `own` it is the site's text.
- `text`: the line under it, finished text.
- `variant`: `plain` (the default), `sun`, `inverse` or `own`.

## States

- `default`: the plain frame.
- `sun`: the `sun` ground with the larger title.
- `inverse`: the `ink` ground with `paper` text.
- `own`: the dashed frame, the site's own ad, with no source.
- `long`: a long source and, on phones, a word wider than the box.
- `zh`: a Chinese title and line.
- `ja`: the site's own ad in Japanese, where a weight replaces the italic.

## Do not

- Rewrite, shorten or translate a title: it is the source's own words.
- Rotate the box or round its corners.
- Build a favicon URL from the source's name: the read contract has none
  yet, so the tile shows the generic icon.
