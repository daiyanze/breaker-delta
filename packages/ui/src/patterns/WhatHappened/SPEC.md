# WhatHappened

## Purpose

The topic page's "What happened" (#127): the model-written summary in a
`Band`, or the note in its place when the summary is withdrawn or there is
none yet. Used on `/topic/<slug>`, under the life of the wave. Not an
island: the earlier versions are a `<details>`.

Top to bottom, a summary is: its labels, the site's words under
"Unverified", its corrections, the text with a drop cap, the version line,
the line that says a model wrote it, the earlier versions.

## Design

- `design/boards/Topic2.dc.html` (board 03), `design/boards/Topic2Mobile.dc.html`
  (board 04) and `design/boards/SummaryStates2.dc.html` (board 51);
  `design/system/components/Notice/README.md` for the correction, which is
  `Notice`'s correction form.
- Type styles `lead-body` ("话题页摘要正文，首字下沉") and `small`; colours
  `ink`, `ink-2`, `red`, `blue`, `tint`; the labels' frame `rule-dashed`
  wide; `--control-min-height` for the earlier versions' button.
- From the boards, through `SUMMARY` in `src/tokens/supplement.ts`: the
  summary's size on phones, its measure, the drop cap, the button's weight,
  the bar beside a note.
- Departures from the boards:
  - the corrections are above the summary (the issue; boards 03 and 04 draw
    them under it), after the labels, which board 51 puts first;
  - the drop cap is `ink`, as on board 51; boards 03 and 04 draw it in
    `red`, which `tokens.json` keeps for other uses;
  - the list of earlier versions leaves out the one shown, counts itself
    without it, and has no list numbers (boards 03 and 04 list three, the
    current one with them, numbered 1 to 3 against versions 3 to 1);
  - the rail says "from this topic's echoes", not "from the echoes below",
    and does not call one language the reference: nothing in the code makes
    one summary text the reference for the others;
  - the version line is two sentences, the version with its time, then the
    reason, which is the data's own sentence;
  - the model line is board 03's in every state (board 51 shortens it), and
    for a flat topic says that code decided it was a wave;
  - "Unverified" has the first sentence of board 51's words, without the
    number (`factGateFirstHandSources`, not in the read contracts), and not
    the second, which the read contracts say nothing may show yet;
  - "Source text not read" says the articles "were not read", not that they
    could not be opened: the pipeline also sets it when it did not try;
  - times have their date;
  - a correction's title is `clip-headline` on desktop and `body` on phones,
    as `Notice`'s is ("启事…里的标题"); the boards draw 17px;
  - gaps of 14 and 18 are `space-3` and `space-4`; a label's side padding of
    10 is `space-2`, its 1px block padding is left out.

- Departures from `tokens.json`'s usage texts, as board 51 (approved
  2026-11-21) draws them, and questions for the owner (lesson L33):
  - `red` on the "Unverified" label and on the bar beside the caution and the
    withdrawal note. `red`'s usage is new waves, the lead's height number,
    stamps, the calendar page and correction titles; here it marks a summary not to be relied on, which
    the label's dashed frame and the words say too;
  - `tint` under the notes. `tint`'s usage is the chart's area, the bottle's
    glass and the comparison column; here it sets the site's own words apart
    from the model's.
- Known gap: once a new version is published after a withdrawal, the page
  lists every correction again, one that quotes the withdrawn version too.
  The read contract does not say which version was withdrawn. The history's
  `withdrawn` annotation has a time but no version, and nothing holds it to
  list every withdrawal, so guessing from it could hide a correction readers
  must see. The database query layer (#57, `packages/queries`) leaves them
  out; the topic page reads fixtures until #62.

## Props

- `id`, `name`: the band's.
- `note`: who wrote the summary; with a summary only.
- `also`: the line with the links to the other languages, in pieces: text,
  or a link with its language's own name.
- `summary`: a published one (`kind: "published"`), or a notice
  (`withdrawn`, `none`): a bold lead and a text.
  - `labels`: "unverified" first. With it there is no drop cap, and
    `caution` is the site's words under it.
  - `corrections`: `title`, `text`, `kept`, newest first; `body`, `version`,
    `reason`, `basis`; `model`, the line under the summary with its link.
  - `earlier`: the button's text and the versions, newest first; `open`
    starts it unfolded, for the catalog.

All of it is finished text. A text the data holds in one language of its own
carries it as `lang`.
- `image`: the news image (`NewsImage`, ADR 0031) in the rail, over the
  `also` line; left out while news images are off.

## States

- `default`: board 03's summary. `open`: its earlier versions unfolded.
- `unverified`, `unread`, `both`: board 51's labels, one and together.
- `short`: a summary shorter than its drop cap is tall.
- `withdrawn`, `none`: the notes.
- `long`: two corrections, labels and words wider than a phone.
  `long-word`: the drop cap before a word wider than a phone.
- `zh`, `ja`: each language's own text, a correction included; the drop cap
  is a Han character.
- `image`, `picture`: the rail with a publisher's image, and with the
  wave's own picture.

## Do not

- Show a summary without `model`, or any of a withdrawn one: pass the
  notice.
- Put the site's own words into the model's text.
- Pass a model-written link or source name.
