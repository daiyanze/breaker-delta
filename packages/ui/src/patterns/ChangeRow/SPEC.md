# ChangeRow

## Purpose

One change on the Changes page (#134): the kind's tag, the topic's title as
the link to its page, one line of what happened, and the time. Used by
`ChangeRows`, one per change in a run. Not an island.

## Design

- `design/system/components/ChangeRow/README.md` (the seven tags and how
  each is drawn, the title as the link, the time at the right, a `hair`
  rule between rows), boards 11 (`design/boards/Changes2.dc.html`) and 12
  (`design/boards/Changes2Mobile.dc.html`).
- Tokens: `ink`, `ink-2`, `red`, `paper`, `blue` (a hovered title),
  `space-1`, `space-3`, `space-5`, the `small` and `clip-headline` type
  styles. From `src/tokens/supplement.ts`: `CHANGE_ROW` (the tag's column
  and frame, the Withdrawn tag's double frame, the title's column).
- Departures from the boards, where the README or the tokens differ:
  - The right of a row is the time the change happened (the README, and
    the issue: "a kind tag, a title and a time"). The boards draw the
    wave's height there.
  - The title is the link, not the whole row (README: "标题是链接").
  - The title is `clip-headline` (24px, 600) at every width: the boards'
    26px and 21px have no token, and `clip-headline` is the token for a
    title in a list row (L33).
  - The tag, the title and the time share a baseline, as in the README's
    preview; the boards push the tag down 4px by hand.
  - The title and the time are one part that wraps as a whole: on phones
    it is the line under the tag, the title taking what the time leaves;
    on desktop it goes under the tag where the band is too narrow for both.
    That is at 960 wide; from 1024 up the tag, the title and the time are
    one line (Playwright on `verify-local up --fixtures busy`, PR #342: 9
    of 9 rows on the tag's line at 1024, 0 of 9 at 960). The boards' flex
    row lets the time wrap alone onto a line of its own.
  - `CHANGE_ROW.main` (300px) is the basis of the title and the time
    together (`ChangeRow-body`). On the boards 300px is the title's column
    alone, with the 60px height beside it.
- The pointer's target (#141): the title link keeps its look and takes a hit
  area at least `control-min-height` each way, an `::after` inset by
  `--control-hit-inset` (`CONTROL.hitInset`).

## Props

- `kind`: the change type (`ChangeType` of `@bd/contracts`); sets the tag's
  look, written as `data-kind`.
- `tag`: the kind's name, finished text in the page's language.
- `title`: the topic's title with its language, and the topic page's href.
- `detail`: one line of what happened, with its language; left out when
  there is none.
- `time`: the clock time shown, finished text, and the instant for
  `<time datetime>`.

## States

- `wave_formed`, `wave_rising`, `summary_updated`, `corrected`,
  `withdrawn`, `verdict`, `went_flat`: one per kind, since each tag is
  drawn differently.
- `no-detail`: a row with no line under the title.
- `long`: a long tag, title and detail, with a word that has no place to
  break.
- `zh`, `ja`: each language's own text.

## Do not

- Add a kind here that the pipeline does not record: the seven tags match
  the seven change types (ADR 0014, README).
- Tell kinds apart by colour alone: each has its own fill or frame.
- Put an icon in the tag (README: "不加图标").
