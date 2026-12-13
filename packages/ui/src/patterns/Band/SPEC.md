# Band

## Purpose

One section of a page (#106): a narrow left rail with the italic section
name and an optional note, and a right column with the content. Every page
is a stack of bands; it is the page-level layout, so a page lays out its
sections with `Band` and nothing of its own.

## Design

- `design/system/README.md`, section "版式": the rail at most `rail`
  (340px) wide, sticky while scrolling; block padding `space-8` (`space-7`
  on phones); on phones the rail becomes the section's heading above the
  content.
- Where this differs from the README: no `rule-thin` rule on top (owner,
  2026-12-13: no rule between sections anywhere on the site). In a page
  column (`.page`) every second band lies on the sea instead: a `tint`
  strip as wide as the window, drawn behind the band, with a wave for its
  top and bottom edge (`WAVE_EDGE`, `--wave-edge-*`), as the landing page's
  bands (`design/landing/README.md`, "Not built as drawn").
- `design/boards/Front2.dc.html` and `design/boards/FrontMobile.dc.html`
  (boards 01 and 02).
- The phone section size (`--phone-section-size`) and the two-column
  breakpoint (`TWO_COLUMNS_FROM`) come from `src/tokens/supplement.ts`.

## Props

- `id`: unique on the page; the name's element id is `band-<id>`, which
  labels the section.
- `anchor`: the section's own element id, optional, for a link from
  another page that names the section (the about page's `#height`, `#who`,
  `#own` and `#open`, #132). It is not `id`, whose heading id `band-<id>`
  the other pages already use.
- `name`: the section name, finished text in the page's language.
- `note`: one sentence under the name, optional.
- `rail`: more of the rail under the note, optional: a link or the
  section's one illustration, as the fading notices' sunset (#122). The
  component that passes it styles it.
- `art`: the section's one illustration (#130, #124): under the heading on
  desktop, and under the `link` when there is one (board 01's
  "Classifieds"); at the heading's right on phones, level with its end
  (`design/system/README.md`, "版式": "小插画缩小后放在标题右侧";
  `design/boards/Record2Mobile.dc.html`, board 08, and board 02). The
  component that passes it sets its size.
- `highlight`: the name on a `sun` highlight (design system, colours:
  `sun` is "栏目名高亮", the section name marked "look here"; board 01's
  "Were we right?"). One band on a page at most.
- `link`: `{ href, text }`, one link to where the section goes on (board
  01's "Open the track record", #123). On desktop it sits under the note
  and the rail is not sticky, so the rail never slides over it; on phones
  it comes after the content (board 02). At least `control-min-height`
  tall.
- `tone`: `sea` puts the band on a `tint` strip as wide as its parent,
  with a wave for its top and bottom edge (`WAVE_EDGE` in
  `src/tokens/supplement.ts`, `--wave-edge-*`), by name (the landing
  page's every other band, which the page lays out itself; `design/landing/README.md`, "Not built as
  drawn"). The strip then holds the page's column itself (`page`), so the
  page puts it where it has the window's full width.
- `children`: the content column.
- `start`: with `aside`, the front band's third part (the index, front
  page redesign 2026-12): a column of its own on the left from
  `THREE_COLUMNS_FROM` (1200px), 4/5 of `rail` wide, with `space-7`
  between the three columns; under the aside in the right rail from
  `TWO_COLUMNS_FROM`; last on phones.
- `wide`: no rail (front page redesign 2026-12, the tide table): the name
  and the note are a heading above the content, on one line from
  `TWO_COLUMNS_FROM`, and the content takes the whole width. `rail`
  follows the note on that line and keeps its width (the tide table's
  range links). Not with `aside`, `art` or `link`.
- `aside`: the front page's right rail (the index, #120). With it the
  band is the front band, the one exception of "版式" ("头版区例外：内容在左，
  索引在右"): the content on the left, the aside in a right rail at most
  `rail` wide and as tall as the content, not sticky, under the content on
  phones. The name is still the section's heading, read out but not shown,
  as boards 01 and 02 show none.

## States

- `default`: a name and a paragraph.
- `note`: with the note under the name.
- `link`: a highlighted name, a note and a link, as the front page's
  "Were we right?" band.
- `long`: a long name and note, which set the rail's wrapping.
- `zh`, `ja`: each language's own text, since the rail's name sets its
  layout.
- `art`: a drawing in the rail, beside the heading on phones.
- `art-link`: a drawing and a link, as the front page's "Classifieds" band:
  the link between the heading and the drawing on desktop.
- `front`: with an `aside`, the front band's layout (#120).
- `sea`: on the `tint` strip with waves for edges (`tone="sea"`).
- `frontThree`: with an `aside` and a `start`, the front band since the
  front page redesign (owner, 2026-12-12; not on the boards): three
  columns from `THREE_COLUMNS_FROM`.
- `wide`: no rail, the heading above and the content across the width
  (owner, 2026-12-12; not on the boards).

## Do not

- Put a second heading level in the rail, or the content in the rail:
  `rail` holds what the board draws under the note, not the section's
  content.
- Change the columns or the breakpoint per page: the sheet's band rule
  (`bandColumns` in `src/styles/checks.ts`) holds them. `aside` is for the
  front page's band alone.
- Nest a band in a band.
