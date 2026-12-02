# Newsstand

## Purpose

The first thing on the front page (#116): a newsstand to switch between the
latest editions. A sign with the title of the edition the page shows, a
striped awning, a row of `EditionPaper`s (one per run, newest on the right),
the next edition (`NextEdition`), a counter, and Delta the cat on the roof
(`NewsstandCat`).

## Design

- `design/system/components/Newsstand/README.md`; boards 01
  (`design/boards/Front2.dc.html`) and 02
  (`design/boards/FrontMobile.dc.html`).
- The papers show as many of the newest as fit with a `space-3` gap
  ("报纸之间"; the boards draw 10 and 8): the oldest hide first and none lies
  on another. `src/styles/papers.ts` works the widths out from the tokens
  as container queries. A hidden paper is `display: none`, so it is not in
  the tab order.
- The papers are newest first in the markup, as on the boards, and the row
  runs right to left.
- "Back to the latest edition" sits beside the sign, in the sign's row. The
  boards have the code for it and no drawing; the README says it takes no
  line of its own. On phones it reads "Latest" (its full words are read
  out).
- The awning is one drawing stretched to the width, 26 stripes on desktop
  and 8 on phones. `red`, `paper`, `ink`, `solid`, `--illustration-stroke`
  for its top edge.
- The board's line under the stand is left out: the band after it has its
  own.
- The other sizes are `NEWSSTAND` (`--newsstand-*`) in
  `src/tokens/supplement.ts`; `NEWSSTAND_PAPERS` (12) is the README's count.
- The Earlier pile and its drawer are `BackIssues` (#117), after the
  counter. The stand keeps the pile's room at its left end (its padding),
  and `.Newsstand-issues` pulls the pile up into it by the pile's and the
  counter's height, so closed it takes no height and open it opens under
  the counter. The papers lie over the drawer's box (`z-index`), so they
  take their clicks. The pile's room makes the row shorter: fewer papers
  show at a width than in #116 (11 at 1280, 7 at 960, 2 at 375 and 320).
- The cat (#118) is `NewsstandCat`, at the roof's right end in
  `.Newsstand-cat`: the room the sign and the way back leave (a flex basis
  of 0, so it takes nothing from them; its margin takes the roof's gap
  back). Where that room is narrower than the cat and the gap, the cat is
  left out (`styles/papers.ts`), so the sign stays on one line and nothing
  overlaps. The roof is as tall as the cat. The papers and the Earlier pile
  do not change with it: they are below the awning, and the cat is cut off
  at the roof line.

## Props

- `name`: the section's name, read out; `title`: the sign; `papersLabel`:
  what the row is. Finished text.
- `back`: only when the edition shown is not the latest: where the latest
  is, its words, and short ones for phones.
- `papers`: `EditionPaper` props, newest first, at most
  `NEWSSTAND_PAPERS`; the one shown has `current`.
- `next`: `NextEdition` props.
- `earlier`: `BackIssues` props, the pile and its drawer.

## States

- `default`: board 01's twelve papers, the latest selected.
- `older`: an older edition selected, with the way back.
- `drawer`: the Earlier pile opened, the drawer under the counter.
- `few`: a young site with three runs, three hours apart.
- `zh`, `ja`: each language's text with the way back; the sign is upright.

## Do not

- Assume a clock hour per paper: one paper is one run.
- Add a paper for a run that did not finish.
- Let the row wrap, scroll or shrink its papers.
