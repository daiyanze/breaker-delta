# RelatedWaves

## Purpose

The topic page's last band, "Also up right now" (#128): a few other waves,
each with its height, its headline and its change, and the link back to the
front page. Not an island. The page leaves the band out when there is no
wave to show.

## Design

- Boards 03 (`design/boards/Topic2.dc.html`) and 04
  (`design/boards/Topic2Mobile.dc.html`), "Also up right now"; boards 22
  and 23 (`design/boards/SourceDetail2.dc.html`), "Waves it helped start",
  which draw the same cards;
  `design/system/components/Headline/README.md` for a headline's size, a
  wave going out (`ink-2`, weight 500), the red number of a wave formed
  today and the hover.
- It uses `Headline`'s classes `Headline-title`, `-fading` and `-link`, and
  its `data-height`. Tokens: the `headline-2`, `headline-3`, `wave-number`
  and `small` styles, `rule-heavy`, `rule-thin`, `space-2` to `space-6`.
  From `src/tokens/supplement.ts`: `HEADLINE`'s sizes and number column,
  `RELATED.column`.
- A headline's size: on phones the second tier's `19 + height ÷ 200 × 8`,
  26, 26 and 25px for board 04's three waves (board: 26, 25, 23). On
  desktop the third tier's `17 + height ÷ 200 × 13` (29, 28 and 26px;
  board: 34, 32, 28): the second tier's would be 44px, too large for a
  column that starts at 240px. Weight, line and tracking are
  the tier's own style, except that a Chinese or Japanese headline has no
  tracking at either width (the design system README, "字距 0").
- Columns from the two-column breakpoint, each at least 240px and wrapping
  (board 03). The gap between them is `space-6` (board: 40px), so that
  three fit beside the rail, and other gaps are the nearest spacing token.
- The link is the band's, under the name on desktop and after the waves on
  phones, where board 04 draws a full-width button.

## Props

- `id`, `name`, `link`: the band's, finished text. `note`: a sentence
  under the name. A source group's page (#136, boards 22 and 23, "Waves it
  helped start") passes a note and no link, and puts where the group came
  in among the wave's sources in `delta`.
- `waves`: in the order to show them: `href` (the topic page), `title` with
  its language, `height`, `formedToday`, `fading`, and `delta`, the change
  as finished text, left out when it is not known.

## States

- `default`: boards 03 and 04's three waves, two formed today and one going
  out.
- `one`: a single wave with no change to tell.
- `long`: five waves, so that they wrap, with a word wider than its column
  and heights in four digits.
- `source`: a source group's page (board 22): two waves, a note, no link,
  and the group's place among each wave's sources in the line.
- `zh`, `ja`: each language's own text. On a Chinese or Japanese page
  (#147) the titles take the CJK second- and third-tier sizes, weight 900,
  line and no tracking through the `--headline-*` and `headline-2`
  variables.

## Do not

- List a wave that went flat: the name says "up".
- Say a wave is new without knowing when it formed.
- Set a headline's size in a page: it comes from `data-height`.
