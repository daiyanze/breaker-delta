# TopicHeader

## Purpose

The top of the topic page (#125): one breadcrumb line with Copy link and
Get the JSON on its right, the headline with the echo stack and the wave's
height, and a strip of four cells, two lines each. Server-rendered; the
`CopyLink` in it is an island. Used on `/topic/<slug>`.

- The two buttons are one group: they stay on the breadcrumb line, and
  when it is too narrow they wrap together. On phones they are equally
  wide and a wrapped group fills its line (board 04).
- Each cell's two lines sit on the strip's own grid rows (`subgrid`), so
  the first lines of a row of cells are equally tall, and so are the
  second lines, even where one wraps.
- With a share card there is a third button, Save image (#129), on phones
  only: under the other two and as wide as both. It is a link that downloads
  the tall card, so it works with scripting off.
- With scripting off, Copy link is hidden (`CopyLink`'s SPEC) and Get the
  JSON stays, since it is a link.
- Under the headline, a sentence can say what the page measured (#647):
  how many independent sources, how many echoes, when it became a wave and
  its height, or when it went flat. It is the first text after the
  headline, so a reader, a search engine or an AI answer can quote it on
  its own. The boards draw no such line; it is the `body` type style in
  `ink-2`, as a page hero's text, no wider than `--page-hero-measure`.
- Later in a topic's life (#151, board 44) the header takes a line or two
  under the breadcrumb, each a paragraph with a bar beside it: that the wave
  went flat, that another topic was merged into this one. A flat topic's
  number is its peak, in `ink-2` at weight 500 like its headline, with a
  label under it ("at its peak"); the echo stack still draws the height.

## Design

- `design/boards/Topic2.dc.html` (board 03) and
  `design/boards/Topic2Mobile.dc.html` (board 04);
  `design/system/components/EchoStack/README.md`;
  `design/system/components/SourceTile/README.md` ("信息带里仍用小圆点表示数量").
- Type styles `headline-lead` (weight, line, tracking), `kicker`,
  `wave-number`, `small`; rules `rule-heavy` above the strip and
  `rule-thin` under it; `hair` between the two rows of cells on phones.
- From the boards, through `TOPIC` in `src/tokens/supplement.ts`: the
  headline's size, the wave number's size on phones, the first line of a
  cell on desktop, the dots.
- Where the boards and the design system differ, the design system wins:
  the number is `wave-number`'s 132px on desktop (board 03: 148px); a wave
  going out, or a flat topic, has its headline in `ink-2` (that token's
  usage, "正在退的浪的标题") at weight 500 (the Headline README).
- `kicker`'s usage is "只在头条使用": only the tallest wave has one.
- `design/boards/TopicStates2.dc.html` (board 44, a reference sheet) for
  the later states. The line under the breadcrumb is a `space-3` /
  `space-4` padded paragraph on `tint` with a `ink-2` bar of
  `--topic-note-bar` (6px, `TOPIC.noteBar`), as the summary's own notes.
  The peak's label is the `small` type style in `ink-2`. Departures from
  board 44: the number keeps the header's size (the sheet draws it at 84px
  to fit three columns); and the strip of a flat topic keeps the header's
  cell form, the value first and its label under it, where the sheet puts
  the label first.
- The buttons' side padding on phones is `space-3` (board 04: 20px), so
  that the Japanese label fits half of a 320px phone on one line.
- Gaps on the boards that no token has (10, 14, 18, 20, 28, 56) are the
  nearest spacing token.
- The pointer's target (#141): the breadcrumb's home link (a short Chinese
  or Japanese word is narrower than a control) keeps its look and takes a
  hit area at least `control-min-height` each way, an `::after` inset by
  `--control-hit-inset` (`CONTROL.hitInset`).

## Props

- `id`: the headline's id, which names the section.
- `breadcrumb`, `home`, `here`: the breadcrumb's name, the link to the
  front page and this page's short name; finished text. Board 03 shows a
  category there, which the read contracts do not have. Without `here` the
  breadcrumb is the link alone.
- `copy`: `CopyLink`'s props. `json`: the JSON's path and the button's text.
- `save`: the tall share card's path, the file name it is saved under and the
  button's text; left out when the topic has no card. The boards draw no such
  button; issue #129 asks for it on phones.
- `notes`: lines under the breadcrumb, each a list of runs: finished text in
  the page's language, or a `{ text, lang }` in its own language (the name
  of the topic merged in). Left out when there is none.
- `kicker`: the line above the tallest wave's headline.
- `title`: the headline and its own language.
- `lead`: one sentence under the headline saying what the page measured
  (#647), finished text in the page's language built from code's figures;
  left out, none.
- `fading`: the wave is going out, or the topic is flat.
- `height`, `stackLabel`: the wave's height and the echo stack's label,
  which names its sheets.
- `peak`: a flat topic's peak height and its label; the number shows it,
  faded, in place of `height`.
- `delta`: the change over 24 hours; left out when there is none to tell.
- `cells`: four of `main`, `note`, with a `short` note for phones and
  `dots` (solid for sources where the story started, rings for the others;
  their `label` is read out). On phones the dots or the short note take the
  note's place, as on board 04. With more than nine sources (`MAX_DOTS`,
  what fits half of a 320px phone) there are no dots.

## States

- `default`: board 03's topic.
- `fading`: not the tallest and going out: no kicker, `ink-2`.
- `flat`: board 44's flat topic: the line under the breadcrumb, the peak,
  faded and labelled, no change and no short name, and the strip of
  formed, peaked, went flat and verdict due.
- `merged`: board 03's topic with board 44's line for a topic merged into
  it, the merged topic's name in Japanese (its own language).
- `many`: more sources than dots: the number alone, with its note on
  phones too.
- `save`: board 03's topic with Save image, which shows on phones only.
- `long`: a breadcrumb that makes the buttons wrap, a word wider than a
  phone, a four-digit height, a note that wraps, and two merged lines, one
  with a word wider than a phone.
- `zh`, `ja`: each language's own text. On a Chinese or Japanese page
  (#147) the title takes the page's heading line (1.16), weight and no
  tracking through the `headline-lead` variables; the design gives no CJK
  size for it, so it keeps its own.

## Do not

- Nest it in a `Band`: it has no rail.
- Pass a model-written URL or source name: every link is built by code
  from the slug.
- Pass dots that add up to another number than the cell says.
- Make Copy link a link, or show it where it cannot copy.
