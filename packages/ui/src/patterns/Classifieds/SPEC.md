# Classifieds

## Purpose

The front page's "Classifieds" section (#124): the echoes that have one
source so far, one `ClassifiedAd` each, in columns, then the site's own ad,
in a `Band` with a note, the link to the Echoes page and a message in a
bottle. With no echo waiting, the section is its name, one sentence and the
link. The Echoes page (#135) uses it too, for its echoes not yet in a wave:
without the link, with only the boxes the page shows and a "Show N more"
link to the next batch (#517). Not an island.

## Design

- `design/boards/Front2.dc.html` and `design/boards/FrontMobile.dc.html`
  (boards 01 and 02), section "Classifieds".
- `design/system/components/ClassifiedAd/README.md`: "桌面三列瀑布流，手机
  两列" (three columns on desktop, two on phones) and the three variants,
  each used once ("每屏各用一次"). The `sun` box is the second and the
  inverse one the fourth, as on the boards; the dashed one is the last.
- `design/system/README.md`, "图和动效清单": "分类广告 | 左栏有漂流瓶插画，
  轻轻起伏 | 4 秒一循环" (the bottle rises and falls, 4 seconds a cycle);
  "版式": the small illustration goes to the right of the heading on phones;
  "插画风格": lines of 2 to 3px, at most one illustration a section.
- Tokens: `ink`, `ink-2`, `paper`, `tint`, `red`, `sun`, `sky`, `blue`,
  `space-3`, `space-4`.
- From `src/tokens/supplement.ts`: `CLASSIFIED` (the narrowest columns,
  210px and 150px, and the bottle's widths, 260px and 120px, from boards 01
  and 02; the README's 4s; the 6 units and 2 degrees of the boards'
  `@keyframes bob`) and `ILLUSTRATION` (the line).
- Where three columns of 210px, or on phones two of 150px, do not fit, there
  are fewer: two just above the breakpoint, one on a 320px phone.
- Departures from the boards: the sea stands still, since the design system
  names the bottle's motion alone (the boards drift the water); the
  bottle's lines are all the illustration line (board 01: 1.5 to 3px) and
  its shine is opaque (the design allows no translucent colour but the
  beam); the Newsletters box has no drawing of its own (board 01's buoy
  would be the section's second illustration); the site's own ad is on
  phones too (the README puts each variant on every screen, board 02 leaves
  it out); the link is the band's text link on phones (board 02: a button).
- The Echoes page: `design/boards/Echoes2.dc.html` and
  `design/boards/Echoes2Mobile.dc.html` (boards 13 and 14), section
  "Classifieds": eleven boxes and the site's own ad, then "Show 160 more"
  (`ECHOES_SHOWN.boxes` in `src/tokens/supplement.ts`). The button is a
  link with `Button`'s class to the same page with the next batch
  (`ECHOES_MORE.boxes`, #517), so it works without JavaScript and the boxes
  not shown are not in the page; the boxes past the first screen are in a
  second list (`Classifieds-rest`), all plain, since the filled boxes are
  used once a screen. Departure from
  boards 13 and 14: the rail keeps the bottle, which the boards leave out,
  because the design system puts it on the Classifieds section
  ("图和动效清单"), and the design system wins over a board.

## Props

- `name`, `note`: the section's name and the rail's note, finished text.
- `link`: `{ href, text }`, the link to the Echoes page; left out on the
  Echoes page.
- `bottle`: the bottle's accessible name.
- `echoes`: one per box, in the edition's order: `id`, `href`, `source` and
  `title` as in `ClassifiedAd`.
- `seeks`: the line under an echo's title, per form of its box: `plain`,
  `sun`, `inverse`.
- `own`: the site's own ad: `href`, `title`, `text`.
- `none`: the one sentence when `echoes` is empty.
- `paged`: the Echoes page: the boxes past `ECHOES_SHOWN.boxes` go in a
  second list after the site's ad. Left out (the front page, whatever
  `classifiedsShown` is), every box is in one list and the ad ends it.
- `more`: `{ href, label }`, the link to the next batch ("Show 24 more");
  left out when every box shows.
- `children`: after the boxes; the front page's fixture note.

## States

- `default`: six echoes and the site's own ad, as on board 01.
- `many`: the front page with fourteen echoes (`classifiedsShown` above
  eleven): one list, the site's ad last.
- `one`: a single echo, so no filled box.
- `none`: no echo waiting: the name, one sentence and the link.
- `long`: a long name, note and link, and titles with a word wider than a
  column.
- `zh`, `ja`: each language's own text; the titles stay the sources' own.
- `echoes`: the Echoes page's first screen (board 13): no link, its own
  lines, eleven echoes, the site's own ad, then "Show 24 more".
- `loaded`: after a press: fourteen echoes, the last three in their own
  columns, then the link to the next batch.

## Do not

- Write or rewrite a title here, or pick the filled boxes by what an echo
  says: they are places in the list.
- Say how many sources make a wave: that is a setting (`waveThreshold`).
- Add a second illustration to the section.
